import type { LanguageCode, TranscriptSegment } from '../types/studio';
import { createId } from '../utils/time';
import type { WorkerOutboundMessage } from '../workers/whisperWorker';

export interface ModelLoadProgress {
  status: string;
  file?: string;
  loaded?: number;
  total?: number;
  progress?: number;
}

class LocalWhisperRunner {
  private worker: Worker | null = null;

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('../workers/whisperWorker.ts', import.meta.url), {
        type: 'module',
      });
    }
    return this.worker;
  }

  terminate() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  downloadModel(
    modelId: string,
    preferWebGpu: boolean,
    onProgress: (p: ModelLoadProgress) => void
  ): Promise<{ device: 'webgpu' | 'wasm' }> {
    const worker = this.getWorker();
    return new Promise((resolve, reject) => {
      const onMessage = (e: MessageEvent<WorkerOutboundMessage>) => {
        const msg = e.data;
        if (msg.type === 'progress') {
          onProgress({
            status: msg.status,
            file: msg.file,
            loaded: msg.loaded,
            total: msg.total,
            progress: msg.progress,
          });
        } else if (msg.type === 'loaded') {
          cleanup();
          resolve({ device: msg.device });
        } else if (msg.type === 'error') {
          cleanup();
          reject(new Error(msg.message));
        }
      };
      const onError = (err: ErrorEvent) => {
        cleanup();
        reject(new Error(err.message || 'Whisper worker failed to initialize.'));
      };
      const cleanup = () => {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
      };
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      worker.postMessage({ type: 'load', modelId, preferWebGpu });
    });
  }

  transcribeLocal(input: {
    projectId: string;
    modelId: string;
    preferWebGpu: boolean;
    monoSamples: Float32Array;
    sampleRate: number;
    language: LanguageCode;
    onProgress: (p: ModelLoadProgress) => void;
  }): Promise<{ segments: TranscriptSegment[]; device: 'webgpu' | 'wasm' }> {
    const worker = this.getWorker();
    return new Promise((resolve, reject) => {
      const onMessage = (e: MessageEvent<WorkerOutboundMessage>) => {
        const msg = e.data;
        if (msg.type === 'progress') {
          input.onProgress({
            status: msg.status,
            file: msg.file,
            loaded: msg.loaded,
            total: msg.total,
            progress: msg.progress,
          });
        } else if (msg.type === 'result') {
          cleanup();
          resolve({
            device: msg.device,
            segments: msg.segments.map((s) => ({
              id: createId('seg'),
              projectId: input.projectId,
              start: s.start,
              end: s.end,
              text: s.text,
              language: input.language,
              approximateTimestamps: true,
            })),
          });
        } else if (msg.type === 'error') {
          cleanup();
          reject(new Error(msg.message));
        }
      };
      const onError = (err: ErrorEvent) => {
        cleanup();
        reject(new Error(err.message || 'Local transcription worker encountered an error.'));
      };
      const cleanup = () => {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
      };
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      // Clone float array so original buffer remains accessible to editor if needed
      worker.postMessage({
        type: 'transcribe',
        modelId: input.modelId,
        preferWebGpu: input.preferWebGpu,
        audio: input.monoSamples.slice(),
        sampleRate: input.sampleRate,
        language: input.language,
      });
    });
  }
}

export const localWhisperRunner = new LocalWhisperRunner();
