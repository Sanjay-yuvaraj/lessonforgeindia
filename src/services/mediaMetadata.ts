import { getResolutionLabel } from '../utils/validation';

export interface ExtractedVideoMetadata {
  durationSec: number;
  width: number;
  height: number;
  resolutionLabel: string;
  hasAudio: boolean;
  thumbnailDataUrl: string;
  filmstripDataUrls: string[];
}

function captureFrame(video: HTMLVideoElement, targetWidth = 320): string {
  const ratio = video.videoWidth > 0 && video.videoHeight > 0 ? video.videoWidth / video.videoHeight : 16 / 9;
  const width = Math.min(targetWidth, Math.max(120, video.videoWidth || targetWidth));
  const height = Math.max(68, Math.round(width / ratio));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#0E1013';
  ctx.fillRect(0, 0, width, height);
  try {
    ctx.drawImage(video, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return '';
  }
}

function waitForEvent(el: HTMLVideoElement, eventName: string, timeoutMs = 6000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for video ${eventName}.`));
    }, timeoutMs);
    const onOk = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error('Could not decode this video file in your browser. It may be corrupted or use an unsupported codec.'));
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      el.removeEventListener(eventName, onOk);
      el.removeEventListener('error', onErr);
    };
    el.addEventListener(eventName, onOk, { once: true });
    el.addEventListener('error', onErr, { once: true });
  });
}

function detectVideoHasAudio(video: HTMLVideoElement): boolean {
  const v = video as HTMLVideoElement & {
    mozHasAudio?: boolean;
    webkitAudioDecodedByteCount?: number;
    audioTracks?: { length: number };
  };
  if (typeof v.mozHasAudio === 'boolean') return v.mozHasAudio;
  if (v.audioTracks && typeof v.audioTracks.length === 'number') return v.audioTracks.length > 0;
  if (typeof v.webkitAudioDecodedByteCount === 'number' && v.webkitAudioDecodedByteCount > 0) return true;
  // Default optimistic; Web Audio decode confirms definitively
  return true;
}

/**
 * Extract video dimensions, duration, poster thumbnail, and filmstrip frames using browser media APIs.
 * Never mutates the original file blob.
 */
export async function extractVideoMetadata(
  blob: Blob,
  onProgress?: (pct: number) => void
): Promise<ExtractedVideoMetadata> {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;

  try {
    onProgress?.(10);
    await waitForEvent(video, 'loadedmetadata', 10000);
    let durationSec = video.duration;
    // Some MediaRecorder WebM blobs report Infinity until seeked to end
    if (!Number.isFinite(durationSec) || durationSec <= 0) {
      video.currentTime = 1e6;
      await waitForEvent(video, 'seeked', 4000).catch(() => {});
      durationSec = Number.isFinite(video.duration) ? video.duration : 0;
      video.currentTime = 0;
      await waitForEvent(video, 'seeked', 4000).catch(() => {});
    }

    const width = video.videoWidth || 0;
    const height = video.videoHeight || 0;
    const resolutionLabel = getResolutionLabel(width, height);
    const hasAudio = detectVideoHasAudio(video);

    onProgress?.(35);
    const safeSeekStart = durationSec > 0.4 ? Math.min(0.3, durationSec * 0.1) : 0;
    video.currentTime = safeSeekStart;
    await waitForEvent(video, 'seeked', 4000).catch(() => {});
    const thumbnailDataUrl = captureFrame(video, 480);

    const filmstripDataUrls: string[] = [];
    const frameCount = durationSec > 2 ? 8 : 4;
    for (let i = 0; i < frameCount; i++) {
      const t = durationSec > 0 ? Math.min(durationSec - 0.05, ((i + 0.5) / frameCount) * durationSec) : 0;
      video.currentTime = Math.max(0, t);
      await waitForEvent(video, 'seeked', 3500).catch(() => {});
      const frame = captureFrame(video, 180);
      if (frame) filmstripDataUrls.push(frame);
      onProgress?.(35 + Math.round(((i + 1) / frameCount) * 55));
    }

    onProgress?.(100);
    return {
      durationSec: Number((durationSec || 0).toFixed(3)),
      width,
      height,
      resolutionLabel,
      hasAudio,
      thumbnailDataUrl,
      filmstripDataUrls,
    };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
