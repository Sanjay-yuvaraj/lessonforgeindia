import type { SubtitleCue, SubtitleStyle, SubtitleTemplateId, TimeRange, TranscriptSegment } from '../types/studio';
import { createId, formatSrtTime, formatVttTime } from './time';
import { remapIntervalToTimeline } from './timeline';

export const SUBTITLE_TEMPLATES: Record<
  SubtitleTemplateId,
  { label: string; style: Partial<SubtitleStyle> }
> = {
  'studio-clean': {
    label: 'Studio Clean',
    style: {
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 24,
      textColor: '#F5F7FA',
      bgColor: '#0E1013',
      bgOpacity: 0.78,
      outline: false,
      shadow: true,
      position: 'bottom',
    },
  },
  'high-contrast': {
    label: 'High Contrast',
    style: {
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 26,
      textColor: '#FFD166',
      bgColor: '#000000',
      bgOpacity: 0.9,
      outline: true,
      shadow: true,
      position: 'bottom',
    },
  },
  chalkboard: {
    label: 'Chalkboard Note',
    style: {
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 22,
      textColor: '#ECF2F0',
      bgColor: '#1E2D24',
      bgOpacity: 0.88,
      outline: false,
      shadow: true,
      position: 'bottom',
    },
  },
  'minimal-outline': {
    label: 'Minimal Outline',
    style: {
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 25,
      textColor: '#FFFFFF',
      bgColor: '#000000',
      bgOpacity: 0,
      outline: true,
      shadow: true,
      position: 'bottom',
    },
  },
};

/**
 * Generate subtitle cues from transcript segments, splitting long utterances into readable captions.
 */
export function generateSubtitlesFromTranscript(
  projectId: string,
  segments: TranscriptSegment[],
  maxCharsPerCue = 84
): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  for (const seg of segments) {
    const text = (seg.editedText ?? seg.text).trim();
    if (!text) continue;

    if (text.length <= maxCharsPerCue) {
      cues.push({
        id: createId('sub'),
        projectId,
        start: Number(seg.start.toFixed(2)),
        end: Number(Math.max(seg.start + 0.5, seg.end).toFixed(2)),
        text,
      });
      continue;
    }

    const words = text.split(/\s+/);
    const chunks: string[] = [];
    let current = '';
    for (const w of words) {
      if ((current + ' ' + w).trim().length > maxCharsPerCue && current.length > 0) {
        chunks.push(current.trim());
        current = w;
      } else {
        current = (current + ' ' + w).trim();
      }
    }
    if (current.trim().length > 0) chunks.push(current.trim());

    const totalDuration = Math.max(0.5, seg.end - seg.start);
    const totalChars = chunks.reduce((a, c) => a + c.length, 0) || 1;
    let cursor = seg.start;

    for (let i = 0; i < chunks.length; i++) {
      const share = chunks[i].length / totalChars;
      const dur = i === chunks.length - 1 ? seg.end - cursor : Math.max(0.4, totalDuration * share);
      cues.push({
        id: createId('sub'),
        projectId,
        start: Number(cursor.toFixed(2)),
        end: Number(Math.min(seg.end, cursor + dur).toFixed(2)),
        text: chunks[i],
      });
      cursor += dur;
    }
  }
  return cues;
}

/**
 * Remap source-based subtitle cues onto the edited timeline after cuts.
 */
export function getSyncedSubtitles(
  cues: SubtitleCue[],
  keptRanges: TimeRange[]
): SubtitleCue[] {
  const result: SubtitleCue[] = [];
  for (const cue of cues) {
    const mapped = remapIntervalToTimeline(cue.start, cue.end, keptRanges);
    if (!mapped) continue;
    result.push({
      ...cue,
      start: mapped.start,
      end: mapped.end,
    });
  }
  return result.sort((a, b) => a.start - b.start);
}

export function exportSubtitlesToSrt(
  cues: SubtitleCue[],
  keptRanges?: TimeRange[]
): string {
  const list = keptRanges ? getSyncedSubtitles(cues, keptRanges) : [...cues].sort((a, b) => a.start - b.start);
  return list
    .map((cue, idx) => {
      const lines = [
        String(idx + 1),
        `${formatSrtTime(cue.start)} --> ${formatSrtTime(cue.end)}`,
        cue.text.trim(),
      ];
      return lines.join('\n');
    })
    .join('\n\n');
}

export function exportSubtitlesToVtt(
  cues: SubtitleCue[],
  keptRanges?: TimeRange[]
): string {
  const list = keptRanges ? getSyncedSubtitles(cues, keptRanges) : [...cues].sort((a, b) => a.start - b.start);
  const body = list
    .map((cue) => `${formatVttTime(cue.start)} --> ${formatVttTime(cue.end)}\n${cue.text.trim()}`)
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

export function findActiveSubtitle(cues: SubtitleCue[], sourceTime: number): SubtitleCue | null {
  for (const cue of cues) {
    if (sourceTime >= cue.start && sourceTime <= cue.end) {
      return cue;
    }
  }
  return null;
}
