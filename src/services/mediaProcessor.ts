import type { FFmpeg } from '@ffmpeg/ffmpeg';
import type { ExportSettings, TimeRange } from '../types/studio';
import { buildFfmpegExportArgs } from '../utils/ffmpegArgs';

export interface RenderProgress {
  stage: 'loading-engine' | 'preparing' | 'rendering' | 'verifying' | 'done';
  message: string;
  /** Progress ratio 0..1 ONLY when reported natively by FFmpeg; null when indeterminate */
  ratio: number | null;
}

export interface RenderRequest {
  sourceBlob: Blob;
  sourceFilename: string;
  sourceWidth: number;
  sourceHeight: number;
  hasAudio: boolean;
  keptRanges: TimeRange[];
  settings: ExportSettings;
  onProgress: (p: RenderProgress) => void;
  signal?: AbortSignal;
}

export interface RenderResult {
  blob: Blob;
  filename: string;
  sizeBytes: number;
  verifiedDurationSec: number;
  verifiedWidth: number;
  verifiedHeight: number;
  engineLabel: string;
  limitations: string[];
}

/**
 * Modular interface allowing a future dedicated cloud or desktop renderer
 * to replace the browser FFmpeg WebAssembly engine cleanly.
 */
export interface MediaProcessor {
  readonly id: string;
  readonly label: string;
  exportMp4(req: RenderRequest): Promise<RenderResult>;
}

function getExtension(name: string): string {
  const m = name.toLowerCase().match(/\.(mp4|mov|webm|mkv)$/);
  return m ? m[0] : '.mp4';
}

async function verifyRenderedVideoBlob(blob: Blob): Promise<{
  durationSec: number;
  width: number;
  height: number;
}> {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Verification timed out.')), 7000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Exported MP4 could not be decoded for playback verification.'));
      };
    });
    return {
      durationSec: Number((video.duration || 0).toFixed(2)),
      width: video.videoWidth || 0,
      height: video.videoHeight || 0,
    };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

export class BrowserFFmpegProcessor implements MediaProcessor {
  readonly id = 'browser-ffmpeg-wasm';
  readonly label = 'FFmpeg WebAssembly (Local Single-Threaded)';
  private ffmpeg: FFmpeg | null = null;
  private fetchFileFn: ((input?: string | File | Blob) => Promise<Uint8Array>) | null = null;
  private loaded = false;

  private async ensureLoaded(onProgress: (p: RenderProgress) => void): Promise<FFmpeg> {
    if (this.ffmpeg && this.loaded && this.fetchFileFn) {
      return this.ffmpeg;
    }

    onProgress({
      stage: 'loading-engine',
      message: 'Loading local FFmpeg WebAssembly engine (first export only)...',
      ratio: null,
    });

    const [{ FFmpeg: FFmpegCtor }, { fetchFile }] = await Promise.all([
      import('@ffmpeg/ffmpeg'),
      import('@ffmpeg/util'),
    ]);

    const instance = new FFmpegCtor();
    // Single-threaded WASM served locally from /ffmpeg/* (no external CDN or COOP/COEP required)
    await instance.load({
      coreURL: '/ffmpeg/ffmpeg-core.js',
      wasmURL: '/ffmpeg/ffmpeg-core.wasm',
    });

    this.ffmpeg = instance;
    this.fetchFileFn = fetchFile;
    this.loaded = true;
    return instance;
  }

  async exportMp4(req: RenderRequest): Promise<RenderResult> {
    const {
      sourceBlob,
      sourceFilename,
      sourceWidth,
      sourceHeight,
      hasAudio,
      keptRanges,
      settings,
      onProgress,
      signal,
    } = req;

    const limitations: string[] = [];
    if (settings.includeSubtitlesBurnIn) {
      limitations.push(
        'Subtitle burn-in is not reliably supported by this single-threaded browser build without bundled fonts. Download the synchronized .SRT or .VTT caption file alongside your MP4.'
      );
    }
    if (settings.includeOverlaysBurnIn) {
      limitations.push(
        'Interactive visual overlays render in the studio preview; browser MP4 export applies all approved cuts, scaling, and audio sync directly.'
      );
    }

    const ffmpeg = await this.ensureLoaded(onProgress);

    if (signal?.aborted) {
      throw new Error('Export cancelled.');
    }

    const progressHandler = ({ progress }: { progress: number }) => {
      if (Number.isFinite(progress) && progress >= 0 && progress <= 1) {
        onProgress({
          stage: 'rendering',
          message: `Encoding MP4 (${Math.round(progress * 100)}%)...`,
          ratio: progress,
        });
      }
    };

    const abortHandler = () => {
      try {
        ffmpeg.terminate();
      } catch {
        // ignore
      }
      this.loaded = false;
      this.ffmpeg = null;
    };

    ffmpeg.on('progress', progressHandler);
    signal?.addEventListener('abort', abortHandler, { once: true });

    const ext = getExtension(sourceFilename);
    const inputName = `input${ext}`;
    const outputName = 'output.mp4';

    try {
      onProgress({
        stage: 'preparing',
        message: 'Staging local video into FFmpeg worker memory...',
        ratio: null,
      });

      if (!this.fetchFileFn) {
        throw new Error('FFmpeg helper failed to initialize.');
      }
      const fileData = await this.fetchFileFn(sourceBlob);
      await ffmpeg.writeFile(inputName, fileData);

      const { args } = buildFfmpegExportArgs({
        inputName,
        outputName,
        keptRanges,
        hasAudio,
        sourceWidth,
        sourceHeight,
        settings,
      });

      onProgress({
        stage: 'rendering',
        message: 'Applying approved cuts and encoding H.264 MP4...',
        ratio: 0,
      });

      const exitCode = await ffmpeg.exec(args);
      if (signal?.aborted) {
        throw new Error('Export cancelled.');
      }
      if (exitCode !== 0) {
        throw new Error(`FFmpeg exited with code ${exitCode}. Try lowering resolution to 720p or Draft quality.`);
      }

      const outData = await ffmpeg.readFile(outputName);
      const outBytes = outData instanceof Uint8Array ? outData : new TextEncoder().encode(String(outData));
      const outputBlob = new Blob([outBytes.slice().buffer], { type: 'video/mp4' });

      if (outputBlob.size < 1024) {
        throw new Error('Export produced an unexpectedly small or empty file.');
      }

      onProgress({
        stage: 'verifying',
        message: 'Verifying playable output duration and dimensions...',
        ratio: null,
      });

      const verified = await verifyRenderedVideoBlob(outputBlob);

      onProgress({
        stage: 'done',
        message: 'Export complete and verified.',
        ratio: 1,
      });

      return {
        blob: outputBlob,
        filename: outputName,
        sizeBytes: outputBlob.size,
        verifiedDurationSec: verified.durationSec,
        verifiedWidth: verified.width,
        verifiedHeight: verified.height,
        engineLabel: this.label,
        limitations,
      };
    } finally {
      ffmpeg.off('progress', progressHandler);
      signal?.removeEventListener('abort', abortHandler);
      if (this.loaded && this.ffmpeg) {
        await this.ffmpeg.deleteFile(inputName).catch(() => {});
        await this.ffmpeg.deleteFile(outputName).catch(() => {});
      }
    }
  }
}

export const defaultMediaProcessor: MediaProcessor = new BrowserFFmpegProcessor();
