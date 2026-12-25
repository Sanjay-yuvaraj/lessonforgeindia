import type { SilenceConfig, SilenceRegion } from '../types/studio';
import { createId, clamp } from './time';

export function rmsToDb(rms: number): number {
  if (rms <= 1e-7) return -96;
  return Number((20 * Math.log10(rms)).toFixed(2));
}

/**
 * Detect silence regions from mono PCM samples with configurable duration, threshold, and padding.
 * Always produces *suggested* regions—never automatically deletes content.
 */
export function detectSilenceFromSamples(
  samples: Float32Array,
  sampleRate: number,
  config: SilenceConfig,
  windowDurationSec = 0.05
): SilenceRegion[] {
  if (samples.length === 0 || sampleRate <= 0) return [];

  const totalDuration = samples.length / sampleRate;
  const windowSize = Math.max(128, Math.floor(sampleRate * windowDurationSec));
  const numWindows = Math.floor(samples.length / windowSize);
  const rawSilences: Array<{ start: number; end: number; dbSum: number; count: number }> = [];

  let active: { start: number; end: number; dbSum: number; count: number } | null = null;

  for (let i = 0; i < numWindows; i++) {
    const startIdx = i * windowSize;
    const endIdx = Math.min(samples.length, startIdx + windowSize);
    let sumSq = 0;
    for (let j = startIdx; j < endIdx; j++) {
      sumSq += samples[j] * samples[j];
    }
    const rms = Math.sqrt(sumSq / (endIdx - startIdx));
    const db = rmsToDb(rms);
    const tStart = startIdx / sampleRate;
    const tEnd = endIdx / sampleRate;

    if (db <= config.thresholdDb) {
      if (!active) {
        active = { start: tStart, end: tEnd, dbSum: db, count: 1 };
      } else {
        active.end = tEnd;
        active.dbSum += db;
        active.count += 1;
      }
    } else if (active) {
      rawSilences.push(active);
      active = null;
    }
  }
  if (active) rawSilences.push(active);

  const regions: SilenceRegion[] = [];
  for (const s of rawSilences) {
    const rawDuration = s.end - s.start;
    if (rawDuration < config.minPauseSec) continue;

    // Apply pre-cut and post-cut padding inward so natural word tails/onsets remain preserved
    const paddedStart = clamp(s.start + config.prePadSec, 0, totalDuration);
    const paddedEnd = clamp(s.end - config.postPadSec, 0, totalDuration);
    const paddedDuration = paddedEnd - paddedStart;
    if (paddedDuration < 0.2) continue;

    regions.push({
      id: createId('pause'),
      start: Number(paddedStart.toFixed(2)),
      end: Number(paddedEnd.toFixed(2)),
      duration: Number(paddedDuration.toFixed(2)),
      avgDb: Number((s.dbSum / Math.max(1, s.count)).toFixed(1)),
      status: 'suggested',
    });
  }

  return regions;
}

/**
 * Compute normalized waveform peaks [0..1] for canvas rendering.
 */
export function computeWaveformPeaks(samples: Float32Array, buckets = 240): number[] {
  if (samples.length === 0 || buckets <= 0) return [];
  const step = Math.max(1, Math.floor(samples.length / buckets));
  const peaks: number[] = [];
  let globalMax = 0.01;

  for (let i = 0; i < buckets; i++) {
    const start = i * step;
    if (start >= samples.length) break;
    const end = Math.min(samples.length, start + step);
    let maxVal = 0;
    for (let j = start; j < end; j++) {
      const abs = Math.abs(samples[j]);
      if (abs > maxVal) maxVal = abs;
    }
    peaks.push(maxVal);
    if (maxVal > globalMax) globalMax = maxVal;
  }

  return peaks.map((p) => Number(Math.min(1, p / globalMax).toFixed(3)));
}
