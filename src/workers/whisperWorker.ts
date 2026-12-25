import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';

// Configure Transformers.js strictly for browser-managed offline caching (no server proxy)
env.allowLocalModels = false;
env.useBrowserCache = true;

export type WorkerInboundMessage =
  | { type: 'load'; modelId: string; preferWebGpu: boolean }
  | {
      type: 'transcribe';
      modelId: string;
      preferWebGpu: boolean;
      audio: Float32Array;
      sampleRate: number;
      language: 'auto' | 'en' | 'ta' | 'hi';
    };

export type WorkerOutboundMessage =
  | {
      type: 'progress';
      status: string;
      file?: string;
      loaded?: number;
      total?: number;
      progress?: number;
    }
  | { type: 'loaded'; modelId: string; device: 'webgpu' | 'wasm' }
  | {
      type: 'result';
      segments: Array<{ start: number; end: number; text: string }>;
      device: 'webgpu' | 'wasm';
    }
  | { type: 'error'; message: string };

let loadedModelId: string | null = null;
let loadedDevice: 'webgpu' | 'wasm' = 'wasm';
let transcriber: AutomaticSpeechRecognitionPipeline | null = null;

function post(msg: WorkerOutboundMessage) {
  (self as unknown as { postMessage: (m: WorkerOutboundMessage) => void }).postMessage(msg);
}

const LANG_NAME_MAP: Record<'en' | 'ta' | 'hi', string> = {
  en: 'english',
  ta: 'tamil',
  hi: 'hindi',
};

async function ensurePipeline(modelId: string, preferWebGpu: boolean) {
  if (transcriber && loadedModelId === modelId) {
    return { transcriber, device: loadedDevice };
  }

  const progressCallback = (info: {
    status?: string;
    file?: string;
    loaded?: number;
    total?: number;
    progress?: number;
  }) => {
    post({
      type: 'progress',
      status: info.status || 'loading',
      file: info.file,
      loaded: info.loaded,
      total: info.total,
      progress: info.progress,
    });
  };

  // Try WebGPU first if requested and supported; fall back cleanly to WASM/CPU
  const tryDevices: Array<'webgpu' | 'wasm'> = preferWebGpu ? ['webgpu', 'wasm'] : ['wasm'];
  let lastError: unknown = null;

  for (const device of tryDevices) {
    try {
      post({ type: 'progress', status: `Initializing ${device.toUpperCase()} runtime...` });
      const instance = await pipeline('automatic-speech-recognition', modelId, {
        device,
        dtype: device === 'webgpu' ? 'fp32' : 'q8',
        progress_callback: progressCallback,
      });
      transcriber = instance as AutomaticSpeechRecognitionPipeline;
      loadedModelId = modelId;
      loadedDevice = device;
      post({ type: 'loaded', modelId, device });
      return { transcriber, device };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Failed to load Whisper ONNX model in browser worker.');
}

function resampleTo16k(input: Float32Array, sourceRate: number): Float32Array {
  const targetRate = 16000;
  if (sourceRate === targetRate) return input;
  const ratio = sourceRate / targetRate;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    out[i] = input[Math.min(input.length - 1, Math.floor(i * ratio))] || 0;
  }
  return out;
}

self.addEventListener('message', async (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;
  try {
    if (msg.type === 'load') {
      await ensurePipeline(msg.modelId, msg.preferWebGpu);
      return;
    }

    if (msg.type === 'transcribe') {
      const { transcriber: asr, device } = await ensurePipeline(msg.modelId, msg.preferWebGpu);
      const audio16k = resampleTo16k(msg.audio, msg.sampleRate);

      post({ type: 'progress', status: `Transcribing locally (${device.toUpperCase()})...` });

      const options: Record<string, unknown> = {
        return_timestamps: true,
        chunk_length_s: 30,
        stride_length_s: 5,
      };
      if (msg.language !== 'auto') {
        options.language = LANG_NAME_MAP[msg.language];
        options.task = 'transcribe';
      }

      const output = (await asr(audio16k, options)) as {
        text?: string;
        chunks?: Array<{ text: string; timestamp: [number, number | null] }>;
      };

      const totalSec = audio16k.length / 16000;
      const segments: Array<{ start: number; end: number; text: string }> = [];

      if (Array.isArray(output.chunks) && output.chunks.length > 0) {
        for (const ch of output.chunks) {
          const txt = (ch.text || '').trim();
          if (!txt) continue;
          const s = Math.max(0, Number(ch.timestamp?.[0] ?? 0));
          const e = Math.max(s + 0.4, Math.min(totalSec, Number(ch.timestamp?.[1] ?? totalSec)));
          segments.push({
            start: Number(s.toFixed(2)),
            end: Number(e.toFixed(2)),
            text: txt,
          });
        }
      } else if (output.text && output.text.trim()) {
        segments.push({
          start: 0,
          end: Number(totalSec.toFixed(2)),
          text: output.text.trim(),
        });
      }

      post({ type: 'result', segments, device });
    }
  } catch (err) {
    post({
      type: 'error',
      message:
        err instanceof Error
          ? err.message
          : 'Local Whisper inference failed. Ensure the model is downloaded and try Whisper Tiny.',
    });
  }
});
