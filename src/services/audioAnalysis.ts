import type { SilenceConfig, SilenceRegion } from '../types/studio';
import { computeWaveformPeaks, detectSilenceFromSamples } from '../utils/silence';

export interface DecodedAudioSummary {
  sampleRate: number;
  durationSec: number;
  hasAudio: boolean;
  waveformPeaks: number[];
  monoSamples: Float32Array;
}

/**
 * Decode audio track from a local video Blob using the browser Web Audio API.
 */
export async function decodeAudioFromBlob(blob: Blob): Promise<DecodedAudioSummary | null> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  const ctx = new AudioCtx();
  try {
    const buffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(buffer.slice(0));
    const channels = audioBuffer.numberOfChannels;
    const length = audioBuffer.length;
    const mono = new Float32Array(length);

    for (let c = 0; c < channels; c++) {
      const data = audioBuffer.getChannelData(c);
      for (let i = 0; i < length; i++) {
        mono[i] += data[i] / channels;
      }
    }

    return {
      sampleRate: audioBuffer.sampleRate,
      durationSec: audioBuffer.duration,
      hasAudio: true,
      waveformPeaks: computeWaveformPeaks(mono, 260),
      monoSamples: mono,
    };
  } catch {
    return null;
  } finally {
    await ctx.close().catch(() => {});
  }
}

export async function runSilenceDetectionOnBlob(
  blob: Blob,
  config: SilenceConfig
): Promise<{ pauses: SilenceRegion[]; waveformPeaks: number[]; hasAudio: boolean }> {
  const decoded = await decodeAudioFromBlob(blob);
  if (!decoded) {
    return { pauses: [], waveformPeaks: [], hasAudio: false };
  }
  const pauses = detectSilenceFromSamples(decoded.monoSamples, decoded.sampleRate, config);
  return {
    pauses,
    waveformPeaks: decoded.waveformPeaks,
    hasAudio: true,
  };
}

/**
 * Downsample mono PCM samples to 16kHz 16-bit PCM WAV bytes for compact transcription chunks.
 */
export function encodeWavChunk16k(
  monoSamples: Float32Array,
  sourceSampleRate: number,
  startSec: number,
  endSec: number,
  targetRate = 16000
): Blob {
  const sIdx = Math.max(0, Math.floor(startSec * sourceSampleRate));
  const eIdx = Math.min(monoSamples.length, Math.floor(endSec * sourceSampleRate));
  const sliceLen = Math.max(1, eIdx - sIdx);
  const ratio = sourceSampleRate / targetRate;
  const outLen = Math.max(1, Math.floor(sliceLen / ratio));

  const wavBuffer = new ArrayBuffer(44 + outLen * 2);
  const view = new DataView(wavBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + outLen * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, outLen * 2, true);

  let offset = 44;
  for (let i = 0; i < outLen; i++) {
    const srcPos = sIdx + Math.floor(i * ratio);
    const sample = Math.max(-1, Math.min(1, monoSamples[Math.min(srcPos, monoSamples.length - 1)] || 0));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  return new Blob([wavBuffer], { type: 'audio/wav' });
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export interface AudioChunkPayload {
  offsetSec: number;
  durationSec: number;
  mimeType: string;
  base64: string;
}

/**
 * Split decoded lesson audio into sequential 16kHz mono WAV chunks for reliable server transcription.
 */
export async function buildTranscriptionChunks(
  blob: Blob,
  chunkDurationSec = 90
): Promise<{ chunks: AudioChunkPayload[]; totalDurationSec: number }> {
  const decoded = await decodeAudioFromBlob(blob);
  if (!decoded || decoded.durationSec <= 0) {
    throw new Error('Could not extract audio track from this video for transcription.');
  }

  const chunks: AudioChunkPayload[] = [];
  for (let start = 0; start < decoded.durationSec; start += chunkDurationSec) {
    const end = Math.min(decoded.durationSec, start + chunkDurationSec);
    if (end - start < 0.25) break;
    const wav = encodeWavChunk16k(decoded.monoSamples, decoded.sampleRate, start, end, 16000);
    const base64 = await blobToBase64(wav);
    chunks.push({
      offsetSec: Number(start.toFixed(2)),
      durationSec: Number((end - start).toFixed(2)),
      mimeType: 'audio/wav',
      base64,
    });
  }

  return { chunks, totalDurationSec: decoded.durationSec };
}
