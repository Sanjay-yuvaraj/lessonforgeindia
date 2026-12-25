export const MAX_VIDEO_FILE_BYTES = 250 * 1024 * 1024; // 250 MB configurable MVP limit
export const RECOMMENDED_MAX_DURATION_SEC = 15 * 60; // 15 minutes

export const SUPPORTED_VIDEO_EXTENSIONS = ['.mp4', '.mov', '.webm', '.mkv'] as const;

export const SUPPORTED_VIDEO_MIMES = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-matroska',
  'video/mkv',
] as const;

export interface FileValidationResult {
  valid: boolean;
  error?: string;
  warning?: string;
}

export function validateVideoFile(
  file: { name: string; size: number; type: string },
  maxBytes = MAX_VIDEO_FILE_BYTES
): FileValidationResult {
  if (!file || !file.name) {
    return { valid: false, error: 'Please select a valid video file.' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected file is empty (0 bytes).' };
  }

  const lowerName = file.name.toLowerCase();
  const hasSupportedExt = SUPPORTED_VIDEO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const mime = (file.type || '').toLowerCase().split(';')[0].trim();
  const hasSupportedMime = !mime || (SUPPORTED_VIDEO_MIMES as readonly string[]).includes(mime);

  if (!hasSupportedExt && !hasSupportedMime) {
    return {
      valid: false,
      error: `Unsupported video format (${file.name}). Upload MP4, MOV, WebM, or MKV.`,
    };
  }

  if (file.size > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `File is ${sizeMb} MB, which exceeds the ${limitMb} MB browser-processing limit for this version.`,
    };
  }

  let warning: string | undefined;
  if (lowerName.endsWith('.mkv') || mime === 'video/x-matroska') {
    warning = 'MKV playback depends on your browser codecs. FFmpeg export will still attempt conversion.';
  } else if (file.size > 150 * 1024 * 1024) {
    warning = 'Large recording (>150 MB). Browser-based export may take longer and use significant memory.';
  }

  return { valid: true, warning };
}

export function validateTimestampRange(
  start: number,
  end: number,
  maxDuration: number
): { valid: boolean; error?: string } {
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return { valid: false, error: 'Timestamps must be valid numbers.' };
  }
  if (start < 0) {
    return { valid: false, error: 'Start time cannot be negative.' };
  }
  if (end <= start) {
    return { valid: false, error: 'End time must be after start time.' };
  }
  if (maxDuration > 0 && end > maxDuration + 0.05) {
    return { valid: false, error: `End time cannot exceed ${maxDuration.toFixed(2)}s.` };
  }
  return { valid: true };
}

export function getResolutionLabel(width: number, height: number): string {
  if (!width || !height) return 'Unknown';
  const maxDim = Math.max(width, height);
  const minDim = Math.min(width, height);
  if (minDim >= 2160 || maxDim >= 3840) return '4K UHD';
  if (minDim >= 1080 || maxDim >= 1920) return '1080p HD';
  if (minDim >= 720 || maxDim >= 1280) return '720p HD';
  if (minDim >= 480) return '480p SD';
  return `${width}×${height}`;
}
