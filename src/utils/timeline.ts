import type { EditDecision, TimeRange } from '../types/studio';
import { clamp } from './time';

/**
 * Merge overlapping or adjacent time ranges (within epsilonSec).
 */
export function mergeRanges(ranges: TimeRange[], epsilonSec = 0.02): TimeRange[] {
  const valid = ranges
    .filter((r) => Number.isFinite(r.start) && Number.isFinite(r.end) && r.end > r.start)
    .map((r) => ({ start: r.start, end: r.end }))
    .sort((a, b) => a.start - b.start);

  if (valid.length === 0) return [];

  const merged: TimeRange[] = [valid[0]];
  for (let i = 1; i < valid.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = valid[i];
    if (curr.start <= prev.end + epsilonSec) {
      prev.end = Math.max(prev.end, curr.end);
    } else {
      merged.push(curr);
    }
  }
  return merged;
}

/**
 * Return merged approved removal ranges clamped to [0, sourceDuration].
 */
export function getApprovedCutRanges(
  decisions: EditDecision[],
  sourceDuration: number
): TimeRange[] {
  if (sourceDuration <= 0) return [];
  const raw = decisions
    .filter((d) => d.action === 'remove' && d.approvalState === 'approved')
    .map((d) => ({
      start: clamp(d.sourceIn, 0, sourceDuration),
      end: clamp(d.sourceOut, 0, sourceDuration),
    }))
    .filter((r) => r.end - r.start >= 0.05);

  return mergeRanges(raw);
}

/**
 * Compute deterministic kept ranges from sourceDuration minus approved cut ranges.
 */
export function computeKeptRanges(
  sourceDuration: number,
  decisions: EditDecision[]
): TimeRange[] {
  if (!Number.isFinite(sourceDuration) || sourceDuration <= 0) return [];
  const cuts = getApprovedCutRanges(decisions, sourceDuration);
  if (cuts.length === 0) {
    return [{ start: 0, end: Number(sourceDuration.toFixed(4)) }];
  }

  const kept: TimeRange[] = [];
  let cursor = 0;

  for (const cut of cuts) {
    if (cut.start > cursor + 0.02) {
      kept.push({
        start: Number(cursor.toFixed(4)),
        end: Number(cut.start.toFixed(4)),
      });
    }
    cursor = Math.max(cursor, cut.end);
  }

  if (sourceDuration > cursor + 0.02) {
    kept.push({
      start: Number(cursor.toFixed(4)),
      end: Number(sourceDuration.toFixed(4)),
    });
  }

  return kept;
}

export function getEditedDuration(keptRanges: TimeRange[]): number {
  return Number(
    keptRanges.reduce((acc, r) => acc + Math.max(0, r.end - r.start), 0).toFixed(4)
  );
}

/**
 * Map a source media timestamp to the edited timeline timestamp.
 * If the timestamp falls inside a cut range, returns the cut boundary on the edited timeline.
 */
export function sourceToTimeline(sourceTime: number, keptRanges: TimeRange[]): number {
  if (keptRanges.length === 0) return 0;
  let timelineCursor = 0;
  for (const range of keptRanges) {
    if (sourceTime < range.start) {
      return Number(timelineCursor.toFixed(4));
    }
    if (sourceTime <= range.end) {
      return Number((timelineCursor + (sourceTime - range.start)).toFixed(4));
    }
    timelineCursor += range.end - range.start;
  }
  return Number(timelineCursor.toFixed(4));
}

/**
 * Map an edited timeline timestamp back to its exact source media timestamp.
 */
export function timelineToSource(timelineTime: number, keptRanges: TimeRange[]): number {
  if (keptRanges.length === 0) return 0;
  const target = Math.max(0, timelineTime);
  let timelineCursor = 0;

  for (const range of keptRanges) {
    const len = range.end - range.start;
    if (target <= timelineCursor + len) {
      return Number((range.start + (target - timelineCursor)).toFixed(4));
    }
    timelineCursor += len;
  }

  return keptRanges[keptRanges.length - 1].end;
}

/**
 * Check if a source timestamp is inside any approved cut range.
 */
export function findActiveCutAt(sourceTime: number, cuts: TimeRange[]): TimeRange | null {
  for (const cut of cuts) {
    if (sourceTime >= cut.start && sourceTime < cut.end - 0.01) {
      return cut;
    }
  }
  return null;
}

/**
 * Remap a source-time interval onto the edited timeline after cuts.
 * Returns null if the interval is completely removed by approved cuts.
 */
export function remapIntervalToTimeline(
  start: number,
  end: number,
  keptRanges: TimeRange[]
): TimeRange | null {
  if (end <= start || keptRanges.length === 0) return null;

  let overlapStart: number | null = null;
  let overlapEnd: number | null = null;
  let cursor = 0;

  for (const range of keptRanges) {
    const s = Math.max(start, range.start);
    const e = Math.min(end, range.end);
    if (e > s + 0.01) {
      const tStart = cursor + (s - range.start);
      const tEnd = cursor + (e - range.start);
      if (overlapStart === null) overlapStart = tStart;
      overlapEnd = tEnd;
    }
    cursor += range.end - range.start;
  }

  if (overlapStart === null || overlapEnd === null || overlapEnd <= overlapStart) {
    return null;
  }
  return {
    start: Number(overlapStart.toFixed(3)),
    end: Number(overlapEnd.toFixed(3)),
  };
}

/**
 * Validate split positions inside kept clips (must be away from boundaries).
 */
export function canSplitAtSourceTime(
  sourceTime: number,
  sourceDuration: number,
  existingSplits: number[],
  minSegmentSec = 0.35
): boolean {
  if (sourceTime < minSegmentSec || sourceTime > sourceDuration - minSegmentSec) {
    return false;
  }
  return existingSplits.every((s) => Math.abs(s - sourceTime) >= minSegmentSec);
}

/**
 * Compute visual clip segments from source duration and split points.
 */
export function buildClipSegments(
  sourceDuration: number,
  splitPoints: number[]
): Array<{ index: number; start: number; end: number; duration: number }> {
  if (sourceDuration <= 0) return [];
  const sorted = Array.from(
    new Set(
      splitPoints
        .filter((p) => Number.isFinite(p) && p > 0.05 && p < sourceDuration - 0.05)
        .map((p) => Number(p.toFixed(3)))
    )
  ).sort((a, b) => a - b);

  const bounds = [0, ...sorted, Number(sourceDuration.toFixed(3))];
  const clips: Array<{ index: number; start: number; end: number; duration: number }> = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const start = bounds[i];
    const end = bounds[i + 1];
    clips.push({
      index: i,
      start,
      end,
      duration: Number((end - start).toFixed(3)),
    });
  }
  return clips;
}

export interface HistoryStack<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createHistory<T>(initial: T): HistoryStack<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistory<T>(stack: HistoryStack<T>, next: T, maxDepth = 40): HistoryStack<T> {
  const past = [...stack.past, stack.present].slice(-maxDepth);
  return { past, present: next, future: [] };
}

export function undoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1];
  return {
    past: stack.past.slice(0, -1),
    present: previous,
    future: [stack.present, ...stack.future],
  };
}

export function redoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.future.length === 0) return stack;
  const next = stack.future[0];
  return {
    past: [...stack.past, stack.present],
    present: next,
    future: stack.future.slice(1),
  };
}
