import type { AspectRatioPreset, ExportSettings, TimeRange } from '../types/studio';

export interface BuildExportArgsInput {
  inputName: string;
  outputName: string;
  keptRanges: TimeRange[];
  hasAudio: boolean;
  sourceWidth: number;
  sourceHeight: number;
  settings: ExportSettings;
}

export interface TargetDimensions {
  width: number;
  height: number;
}

function makeEven(n: number): number {
  const rounded = Math.round(n);
  return rounded % 2 === 0 ? Math.max(2, rounded) : Math.max(2, rounded - 1);
}

export function computeTargetDimensions(
  sourceWidth: number,
  sourceHeight: number,
  resolution: ExportSettings['resolution'],
  aspectRatio: AspectRatioPreset
): TargetDimensions {
  const safeW = sourceWidth > 0 ? sourceWidth : 1280;
  const safeH = sourceHeight > 0 ? sourceHeight : 720;

  let baseLong = Math.max(safeW, safeH);
  let targetRatio = safeW / safeH;

  if (aspectRatio === '16:9') targetRatio = 16 / 9;
  else if (aspectRatio === '9:16') targetRatio = 9 / 16;
  else if (aspectRatio === '4:5') targetRatio = 4 / 5;

  if (resolution === '720p') {
    baseLong = targetRatio >= 1 ? 1280 : 1280;
  } else if (resolution === '1080p') {
    baseLong = targetRatio >= 1 ? 1920 : 1920;
  }

  let width: number;
  let height: number;
  if (targetRatio >= 1) {
    width = baseLong;
    height = width / targetRatio;
  } else {
    height = baseLong;
    width = height * targetRatio;
  }

  return { width: makeEven(width), height: makeEven(height) };
}

export function estimateExportSizeBytes(durationSec: number, quality: ExportSettings['quality'], resolution: ExportSettings['resolution']): number {
  const resFactor = resolution === '1080p' ? 1.85 : resolution === '720p' ? 1.0 : 1.25;
  const kbps = quality === 'high' ? 3500 : quality === 'standard' ? 1900 : 950;
  const audioKbps = 128;
  return Math.round(((kbps * resFactor + audioKbps) * 1000 * Math.max(0.5, durationSec)) / 8);
}

/**
 * Structured, injection-safe FFmpeg argument generator.
 * Never accepts raw command strings from user input.
 */
export function buildFfmpegExportArgs(input: BuildExportArgsInput): {
  args: string[];
  targetDims: TargetDimensions;
} {
  const { inputName, outputName, keptRanges, hasAudio, sourceWidth, sourceHeight, settings } = input;
  const ranges = keptRanges.filter((r) => r.end > r.start + 0.05);
  if (ranges.length === 0) {
    throw new Error('Cannot export an empty timeline: all sections are removed.');
  }

  const targetDims = computeTargetDimensions(
    sourceWidth,
    sourceHeight,
    settings.resolution,
    settings.aspectRatio
  );

  const crf = settings.quality === 'high' ? '20' : settings.quality === 'standard' ? '24' : '29';
  const preset = settings.quality === 'high' ? 'fast' : 'ultrafast';

  // Fit source cleanly inside target canvas using pad (no stretched distortion)
  const scalePadFilter =
    `scale=${targetDims.width}:${targetDims.height}:force_original_aspect_ratio=decrease,` +
    `pad=${targetDims.width}:${targetDims.height}:(ow-iw)/2:(oh-ih)/2:color=#0E1013,setsar=1`;

  const filterParts: string[] = [];
  const concatInputs: string[] = [];

  ranges.forEach((r, idx) => {
    const s = r.start.toFixed(3);
    const e = r.end.toFixed(3);
    filterParts.push(`[0:v]trim=start=${s}:end=${e},setpts=PTS-STARTPTS[v${idx}]`);
    if (hasAudio) {
      filterParts.push(`[0:a]atrim=start=${s}:end=${e},asetpts=PTS-STARTPTS[a${idx}]`);
      concatInputs.push(`[v${idx}][a${idx}]`);
    } else {
      concatInputs.push(`[v${idx}]`);
    }
  });

  if (ranges.length === 1) {
    filterParts.push(`[v0]${scalePadFilter}[vout]`);
    if (hasAudio) {
      filterParts.push(`[a0]anull[aout]`);
    }
  } else if (hasAudio) {
    filterParts.push(`${concatInputs.join('')}concat=n=${ranges.length}:v=1:a=1[vcat][aout]`);
    filterParts.push(`[vcat]${scalePadFilter}[vout]`);
  } else {
    filterParts.push(`${concatInputs.join('')}concat=n=${ranges.length}:v=1:a=0[vcat]`);
    filterParts.push(`[vcat]${scalePadFilter}[vout]`);
  }

  const args: string[] = [
    '-i',
    inputName,
    '-filter_complex',
    filterParts.join(';'),
    '-map',
    '[vout]',
  ];

  if (hasAudio) {
    args.push('-map', '[aout]', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100');
  } else {
    args.push('-an');
  }

  args.push(
    '-c:v',
    'libx264',
    '-preset',
    preset,
    '-crf',
    crf,
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-y',
    outputName
  );

  return { args, targetDims };
}
