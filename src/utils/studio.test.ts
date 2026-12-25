import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClipSegments,
  canSplitAtSourceTime,
  computeKeptRanges,
  createHistory,
  getEditedDuration,
  mergeRanges,
  pushHistory,
  redoHistory,
  remapIntervalToTimeline,
  sourceToTimeline,
  timelineToSource,
  undoHistory,
} from './timeline';
import { computeWaveformPeaks, detectSilenceFromSamples, rmsToDb } from './silence';
import {
  exportSubtitlesToSrt,
  exportSubtitlesToVtt,
  generateSubtitlesFromTranscript,
  getSyncedSubtitles,
} from './subtitles';
import { validateTimestampRange, validateVideoFile } from './validation';
import { buildFfmpegExportArgs, computeTargetDimensions } from './ffmpegArgs';
import { formatSrtTime, formatTimecode, sanitizeFilename } from './time';
import {
  analyzeTranscriptLocally,
  generateLocalChapters,
  generateLocalContentPack,
  generateLocalEditSuggestions,
} from '../services/localAnalyzer';
import type { EditDecision, TranscriptSegment } from '../types/studio';

function makeCut(sourceIn: number, sourceOut: number, approvalState: EditDecision['approvalState'] = 'approved'): EditDecision {
  return {
    id: `cut_${sourceIn}_${sourceOut}`,
    projectId: 'p1',
    sourceIn,
    sourceOut,
    action: 'remove',
    approvalState,
    category: 'manual-cut',
    reason: 'test',
    createdAt: 0,
  };
}

test('mergeRanges merges overlapping and adjacent ranges', () => {
  const merged = mergeRanges([
    { start: 5, end: 8 },
    { start: 2, end: 5.01 },
    { start: 10, end: 12 },
    { start: 11, end: 14 },
  ]);
  assert.deepEqual(merged, [
    { start: 2, end: 8 },
    { start: 10, end: 14 },
  ]);
});

test('computeKeptRanges ignores unapproved suggestions and subtracts approved cuts', () => {
  const kept = computeKeptRanges(30, [
    makeCut(5, 10, 'approved'),
    makeCut(15, 20, 'suggested'),
    makeCut(22, 25, 'rejected'),
  ]);
  assert.deepEqual(kept, [
    { start: 0, end: 5 },
    { start: 10, end: 30 },
  ]);
  assert.equal(getEditedDuration(kept), 25);
});

test('bidirectional sourceToTimeline and timelineToSource stay deterministic', () => {
  const kept = computeKeptRanges(40, [makeCut(10, 20, 'approved')]);
  assert.equal(sourceToTimeline(5, kept), 5);
  assert.equal(sourceToTimeline(15, kept), 10);
  assert.equal(sourceToTimeline(25, kept), 15);
  assert.equal(timelineToSource(5, kept), 5);
  assert.equal(timelineToSource(15, kept), 25);
});

test('remapIntervalToTimeline removes intervals fully inside cuts and shifts later intervals', () => {
  const kept = computeKeptRanges(30, [makeCut(5, 15, 'approved')]);
  assert.equal(remapIntervalToTimeline(6, 12, kept), null);
  assert.deepEqual(remapIntervalToTimeline(18, 22, kept), { start: 8, end: 12 });
});

test('canSplitAtSourceTime and buildClipSegments handle boundaries cleanly', () => {
  assert.equal(canSplitAtSourceTime(0.1, 20, []), false);
  assert.equal(canSplitAtSourceTime(10, 20, [10.1]), false);
  assert.equal(canSplitAtSourceTime(10, 20, [4]), true);

  const clips = buildClipSegments(20, [12, 5]);
  assert.equal(clips.length, 3);
  assert.equal(clips[0].duration, 5);
  assert.equal(clips[1].duration, 7);
  assert.equal(clips[2].duration, 8);
});

test('undo/redo history stack works accurately', () => {
  let h = createHistory([1]);
  h = pushHistory(h, [1, 2]);
  h = pushHistory(h, [1, 2, 3]);
  h = undoHistory(h);
  assert.deepEqual(h.present, [1, 2]);
  h = redoHistory(h);
  assert.deepEqual(h.present, [1, 2, 3]);
});

test('detectSilenceFromSamples identifies silent gaps with padding', () => {
  const sampleRate = 1000;
  const totalSec = 8;
  const samples = new Float32Array(sampleRate * totalSec);
  // Active tone 0..2s and 5..8s; silence 2..5s
  for (let i = 0; i < 2000; i++) samples[i] = 0.5 * Math.sin(i * 0.1);
  for (let i = 5000; i < 8000; i++) samples[i] = 0.5 * Math.sin(i * 0.1);

  const pauses = detectSilenceFromSamples(samples, sampleRate, {
    minPauseSec: 1.0,
    thresholdDb: -30,
    prePadSec: 0.15,
    postPadSec: 0.15,
  });
  assert.equal(pauses.length, 1);
  assert.ok(pauses[0].start >= 2.1 && pauses[0].start <= 2.25);
  assert.ok(pauses[0].end >= 4.75 && pauses[0].end <= 4.9);
  assert.equal(pauses[0].status, 'suggested');
  assert.ok(rmsToDb(0) <= -90);
  const peaks = computeWaveformPeaks(samples, 20);
  assert.equal(peaks.length, 20);
  assert.ok(peaks.some((p) => p > 0.5));
});

test('subtitle generation, cut synchronization, SRT and VTT exports work properly', () => {
  const segs: TranscriptSegment[] = [
    { id: 's1', projectId: 'p1', start: 0, end: 4, text: 'Welcome to wave optics.', language: 'en' },
    { id: 's2', projectId: 'p1', start: 8, end: 12, text: 'Interference creates fringes.', language: 'en' },
  ];
  const cues = generateSubtitlesFromTranscript('p1', segs, 60);
  assert.equal(cues.length, 2);

  const kept = computeKeptRanges(15, [makeCut(4, 8, 'approved')]);
  const synced = getSyncedSubtitles(cues, kept);
  assert.equal(synced[1].start, 4);
  assert.equal(synced[1].end, 8);

  const srt = exportSubtitlesToSrt(cues, kept);
  assert.match(srt, /00:00:04,000 --> 00:00:08,000/);

  const vtt = exportSubtitlesToVtt(cues, kept);
  assert.ok(vtt.startsWith('WEBVTT'));
  assert.match(vtt, /00:00:04\.000 --> 00:00:08\.000/);
});

test('upload and timestamp validation catch invalid files cleanly', () => {
  assert.equal(validateVideoFile({ name: 'lesson.mp4', size: 1024, type: 'video/mp4' }).valid, true);
  assert.equal(validateVideoFile({ name: 'empty.mp4', size: 0, type: 'video/mp4' }).valid, false);
  assert.equal(validateVideoFile({ name: 'notes.pdf', size: 1024, type: 'application/pdf' }).valid, false);
  assert.equal(validateVideoFile({ name: 'huge.mp4', size: 300 * 1024 * 1024, type: 'video/mp4' }).valid, false);
  assert.equal(validateVideoFile({ name: 'clip.mkv', size: 1024, type: 'video/x-matroska' }).valid, true);

  assert.equal(validateTimestampRange(2, 5, 10).valid, true);
  assert.equal(validateTimestampRange(5, 2, 10).valid, false);
  assert.equal(validateTimestampRange(0, 12, 10).valid, false);
});

test('FFmpeg argument builder generates safe trim/concat pipeline without shell strings', () => {
  const dims = computeTargetDimensions(1920, 1080, '720p', '16:9');
  assert.deepEqual(dims, { width: 1280, height: 720 });

  const { args } = buildFfmpegExportArgs({
    inputName: 'input.webm',
    outputName: 'output.mp4',
    keptRanges: [
      { start: 0, end: 4 },
      { start: 6, end: 10 },
    ],
    hasAudio: true,
    sourceWidth: 1280,
    sourceHeight: 720,
    settings: {
      format: 'mp4',
      resolution: '720p',
      quality: 'standard',
      aspectRatio: '16:9',
      includeSubtitlesBurnIn: false,
      includeOverlaysBurnIn: false,
      alsoDownloadSrt: false,
    },
  });

  assert.ok(args.includes('-filter_complex'));
  const fc = args[args.indexOf('-filter_complex') + 1];
  assert.match(fc, /concat=n=2:v=1:a=1/);
  assert.ok(args.includes('libx264'));
  assert.ok(args.includes('aac'));
});

test('timecode formatting and filename sanitization', () => {
  assert.equal(formatTimecode(65.42), '01:05.42');
  assert.equal(formatTimecode(3661, false), '01:01:01');
  assert.equal(formatSrtTime(3661.5), '01:01:01,500');
  assert.equal(sanitizeFilename('../../evil:name?.mp4'), 'evilname.mp4');
});

test('localAnalyzer extracts topics, concepts, repetitions, and filler slips with zero network calls', () => {
  const segs: TranscriptSegment[] = [
    { id: 't1', projectId: 'p1', start: 0, end: 4, text: 'Can you hear me? Testing testing microphone check.', language: 'en' },
    { id: 't2', projectId: 'p1', start: 4, end: 12, text: 'Momentum is defined as the product of mass and velocity in classical physics.', language: 'en' },
    { id: 't3', projectId: 'p1', start: 12, end: 18, text: 'Um let me repeat that formula because velocity determines kinetic energy.', language: 'en' },
    { id: 't4', projectId: 'p1', start: 18, end: 25, text: 'Momentum is defined as the product of mass and velocity in classical physics.', language: 'en' },
    { id: 't5', projectId: 'p1', start: 42, end: 50, text: 'Electromagnetic waves carry radiant energy through empty vacuum space.', language: 'en' },
  ];

  const analysis = analyzeTranscriptLocally(segs, 'Physics');
  assert.equal(analysis.modelUsed, 'Local On-Device Analyzer');
  assert.ok(analysis.terminology.some((t) => /momentum|velocity|physics/i.test(t)));
  assert.ok(analysis.importantConcepts.some((c) => /momentum/i.test(c.term)));
  assert.ok(analysis.repeatedStatements.length >= 1);
  assert.ok(analysis.possibleMistakes.length >= 1);

  const suggestions = generateLocalEditSuggestions(
    'p1',
    segs,
    [{ id: 'p_1', start: 25, end: 28, duration: 3.0, avgDb: -52, status: 'suggested' }],
    55
  );
  assert.ok(suggestions.every((s) => s.approvalState === 'suggested'));
  assert.ok(suggestions.some((s) => s.category === 'long-pause'));
  assert.ok(suggestions.some((s) => s.category === 'intro-chatter'));
  assert.ok(suggestions.some((s) => s.category === 'retake'));
  assert.ok(suggestions.some((s) => s.category === 'repetition'));

  const chapters = generateLocalChapters('p1', segs, 'Physics', 'Mechanics Basics');
  assert.ok(chapters.length >= 2);
  assert.equal(chapters[0].timestampSec, 0);

  const pack = generateLocalContentPack(segs, 'Physics', 'Grade 11', 'Momentum Lesson', 'Prof. Nair');
  assert.ok((pack.titles?.length ?? 0) >= 3);
  assert.ok(pack.description?.includes('Momentum Lesson'));
  assert.ok((pack.revisionQuestions?.length ?? 0) >= 1);
  assert.ok((pack.glossary?.length ?? 0) >= 1);
});

