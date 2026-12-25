import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Loader2, X } from 'lucide-react';
import type {
  AspectRatioPreset,
  ExportRecord,
  ExportSettings,
  MediaAsset,
  SubtitleCue,
  TimeRange,
} from '../types/studio';
import { defaultMediaProcessor, type RenderProgress, type RenderResult } from '../services/mediaProcessor';
import { estimateExportSizeBytes } from '../utils/ffmpegArgs';
import { exportSubtitlesToSrt, exportSubtitlesToVtt } from '../utils/subtitles';
import { createId, formatBytes, formatTimecode, sanitizeFilename } from '../utils/time';
import { getEditedDuration } from '../utils/timeline';

interface ExportModalProps {
  open: boolean;
  projectId: string;
  projectName: string;
  media: MediaAsset | null;
  sourceBlob: Blob | null;
  keptRanges: TimeRange[];
  subtitles: SubtitleCue[];
  defaultAspectRatio: AspectRatioPreset;
  onClose: () => void;
  onExportCompleted: (record: ExportRecord) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  projectId,
  projectName,
  media,
  sourceBlob,
  keptRanges,
  subtitles,
  defaultAspectRatio,
  onClose,
  onExportCompleted,
}) => {
  const [resolution, setResolution] = useState<ExportSettings['resolution']>('720p');
  const [quality, setQuality] = useState<ExportSettings['quality']>('standard');
  const [aspectRatio, setAspectRatio] = useState<AspectRatioPreset>(defaultAspectRatio);
  const [alsoDownloadSrt, setAlsoDownloadSrt] = useState(subtitles.length > 0);
  const [includeSubtitlesBurnIn, setIncludeSubtitlesBurnIn] = useState(false);

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<RenderProgress | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<RenderResult | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [abortController, setAbortController] = useState<AbortController | null>(null);

  useEffect(() => {
    setAspectRatio(defaultAspectRatio);
  }, [defaultAspectRatio]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!open) return null;

  const editedDuration = getEditedDuration(keptRanges);
  const estimatedSize = estimateExportSizeBytes(editedDuration, quality, resolution);
  const baseFilename = sanitizeFilename(projectName, 'lessonforge-export');

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleStartExport = async () => {
    if (!media || !sourceBlob) {
      setError('No source recording is loaded.');
      return;
    }
    if (keptRanges.length === 0) {
      setError('All video segments are removed. Keep at least one section before exporting.');
      return;
    }

    setError('');
    setResult(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }

    const controller = new AbortController();
    setAbortController(controller);
    setRunning(true);

    const settings: ExportSettings = {
      format: 'mp4',
      resolution,
      quality,
      aspectRatio,
      includeSubtitlesBurnIn,
      includeOverlaysBurnIn: false,
      alsoDownloadSrt,
    };

    try {
      const renderRes = await defaultMediaProcessor.exportMp4({
        sourceBlob,
        sourceFilename: media.originalFilename,
        sourceWidth: media.width,
        sourceHeight: media.height,
        hasAudio: media.hasAudio,
        keptRanges,
        settings,
        onProgress: (p) => setProgress(p),
        signal: controller.signal,
      });

      const finalFilename = `${baseFilename}.mp4`;
      const finalRes = { ...renderRes, filename: finalFilename };
      setResult(finalRes);
      setPreviewUrl(URL.createObjectURL(renderRes.blob));

      if (alsoDownloadSrt && subtitles.length > 0) {
        const srt = exportSubtitlesToSrt(subtitles, keptRanges);
        triggerDownload(new Blob([srt], { type: 'text/plain;charset=utf-8' }), `${baseFilename}.srt`);
      }

      onExportCompleted({
        id: createId('exp'),
        projectId,
        filename: finalFilename,
        settings,
        status: 'completed',
        outputSizeBytes: renderRes.sizeBytes,
        verifiedDurationSec: renderRes.verifiedDurationSec,
        verifiedWidth: renderRes.verifiedWidth,
        verifiedHeight: renderRes.verifiedHeight,
        notes: renderRes.limitations.join(' '),
        createdAt: Date.now(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed.';
      setError(msg);
      if (msg.toLowerCase().includes('cancelled')) {
        onExportCompleted({
          id: createId('exp'),
          projectId,
          filename: `${baseFilename}.mp4`,
          settings,
          status: 'cancelled',
          createdAt: Date.now(),
        });
      }
    } finally {
      setRunning(false);
      setAbortController(null);
    }
  };

  const handleCancelExport = () => {
    abortController?.abort();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-xl rounded-md border border-[#2A313D] bg-[#14171C] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#262B34] px-6 py-4">
          <h2 id="export-modal-title" className="text-base font-semibold text-[#E8ECF2]">
            Export Lesson MP4
          </h2>
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            aria-label="Close export modal"
            className="rounded p-1.5 text-[#9BA4B2] hover:bg-[#232832] hover:text-[#E8ECF2] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Summary */}
          <div className="grid grid-cols-3 gap-3 rounded border border-[#262B34] bg-[#0E1013] px-4 py-3 text-xs">
            <div>
              <div className="text-[#6F7887]">Edited Duration</div>
              <div className="font-mono text-sm text-[#E8ECF2] tabular-nums">
                {formatTimecode(editedDuration)}
              </div>
            </div>
            <div>
              <div className="text-[#6F7887]">Kept Segments</div>
              <div className="font-mono text-sm text-[#E8ECF2] tabular-nums">{keptRanges.length}</div>
            </div>
            <div>
              <div className="text-[#6F7887]">Est. Output Size</div>
              <div className="font-mono text-sm text-[#E8ECF2] tabular-nums">
                ~{formatBytes(estimatedSize)}
              </div>
            </div>
          </div>

          {/* Options */}
          {!result && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <label className="text-xs text-[#9BA4B2]">
                  Resolution
                  <select
                    value={resolution}
                    disabled={running}
                    onChange={(e) => setResolution(e.target.value as ExportSettings['resolution'])}
                    className="mt-1.5 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-2 text-xs text-[#E8ECF2]"
                  >
                    <option value="720p">720p HD</option>
                    <option value="1080p">1080p HD</option>
                    <option value="original">Original</option>
                  </select>
                </label>

                <label className="text-xs text-[#9BA4B2]">
                  Quality Preset
                  <select
                    value={quality}
                    disabled={running}
                    onChange={(e) => setQuality(e.target.value as ExportSettings['quality'])}
                    className="mt-1.5 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-2 text-xs text-[#E8ECF2]"
                  >
                    <option value="draft">Draft (Fast)</option>
                    <option value="standard">Standard</option>
                    <option value="high">High Quality</option>
                  </select>
                </label>

                <label className="text-xs text-[#9BA4B2]">
                  Aspect Ratio
                  <select
                    value={aspectRatio}
                    disabled={running}
                    onChange={(e) => setAspectRatio(e.target.value as AspectRatioPreset)}
                    className="mt-1.5 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-2 text-xs text-[#E8ECF2]"
                  >
                    <option value="original">Original</option>
                    <option value="16:9">16:9 YouTube</option>
                    <option value="9:16">9:16 Vertical</option>
                    <option value="4:5">4:5 Social</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2 text-xs text-[#B8C0CC]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={running || subtitles.length === 0}
                    checked={alsoDownloadSrt}
                    onChange={(e) => setAlsoDownloadSrt(e.target.checked)}
                    className="accent-[#E09F3E]"
                  />
                  Download synchronized .SRT captions alongside MP4 ({subtitles.length}{' '}
                  {subtitles.length === 1 ? 'cue' : 'cues'})
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={running}
                    checked={includeSubtitlesBurnIn}
                    onChange={(e) => setIncludeSubtitlesBurnIn(e.target.checked)}
                    className="accent-[#E09F3E]"
                  />
                  Check caption burn-in compatibility notice
                </label>
              </div>

              <div className="flex items-start gap-2.5 rounded border border-[#262B34] bg-[#0E1013] p-3 text-[11px] text-[#9BA4B2]">
                <AlertTriangle className="h-4 w-4 text-[#D99B26] shrink-0 mt-0.5" />
                <p>
                  Rendering runs locally in your browser using single-threaded FFmpeg WebAssembly (H.264 + AAC). First export loads the local WASM core (~33 MB). Subtitle burn-in and dynamic visual overlay compositing are unavailable in this single-threaded browser engine—synchronized SRT/VTT files are exported instead.
                </p>
              </div>
            </div>
          )}

          {/* Running State */}
          {running && progress && (
            <div className="space-y-2 rounded border border-[#2A313D] bg-[#0E1013] p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-[#E8ECF2]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E09F3E]" />
                {progress.message}
              </div>
              {progress.ratio !== null ? (
                <div className="h-2 w-full overflow-hidden rounded bg-[#262B34]">
                  <div
                    className="h-full bg-[#E09F3E] transition-all"
                    style={{ width: `${Math.round(progress.ratio * 100)}%` }}
                  />
                </div>
              ) : (
                <p className="text-[11px] text-[#6F7887]">
                  Progress percentage is shown once FFmpeg begins frame encoding.
                </p>
              )}
            </div>
          )}

          {/* Error State */}
          {error && (
            <div className="rounded border border-[#E05252]/40 bg-[#E05252]/10 p-3 text-xs text-[#F3A5A5]">
              {error}
            </div>
          )}

          {/* Completed & Verified State */}
          {result && (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded border border-[#2EB67D]/40 bg-[#2EB67D]/10 p-3 text-xs text-[#B7ECD5]">
                <CheckCircle2 className="h-4 w-4 text-[#2EB67D] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#E8ECF2]">MP4 exported and playback-verified</p>
                  <p className="mt-0.5 font-mono tabular-nums text-[11px]">
                    {result.verifiedWidth}×{result.verifiedHeight} · {formatTimecode(result.verifiedDurationSec)} ·{' '}
                    {formatBytes(result.sizeBytes)}
                  </p>
                </div>
              </div>

              {previewUrl && (
                <video
                  src={previewUrl}
                  controls
                  className="w-full max-h-[240px] rounded border border-[#262B34] bg-black"
                />
              )}

              {result.limitations.length > 0 && (
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-[#9BA4B2]">
                  {result.limitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => triggerDownload(result.blob, result.filename)}
                  className="inline-flex items-center gap-2 rounded bg-[#E09F3E] px-4 py-2 text-xs font-semibold text-[#111317] hover:bg-[#ECB054]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download {result.filename}
                </button>
                {subtitles.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          new Blob([exportSubtitlesToSrt(subtitles, keptRanges)], { type: 'text/plain;charset=utf-8' }),
                          `${baseFilename}.srt`
                        )
                      }
                      className="rounded border border-[#2A313D] px-3 py-2 text-xs text-[#E8ECF2] hover:bg-[#232832]"
                    >
                      Download .SRT
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          new Blob([exportSubtitlesToVtt(subtitles, keptRanges)], { type: 'text/vtt;charset=utf-8' }),
                          `${baseFilename}.vtt`
                        )
                      }
                      className="rounded border border-[#2A313D] px-3 py-2 text-xs text-[#E8ECF2] hover:bg-[#232832]"
                    >
                      Download .VTT
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#262B34] px-6 py-3.5">
          {running ? (
            <button
              type="button"
              onClick={handleCancelExport}
              className="rounded border border-[#E05252]/50 px-4 py-2 text-xs font-medium text-[#F08A8A] hover:bg-[#E05252]/10"
            >
              Cancel Render
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="rounded border border-[#2A313D] px-4 py-2 text-xs font-medium text-[#9BA4B2] hover:bg-[#232832] hover:text-[#E8ECF2]"
              >
                {result ? 'Done' : 'Cancel'}
              </button>
              {!result && (
                <button
                  type="button"
                  onClick={handleStartExport}
                  disabled={!media || !sourceBlob}
                  className="inline-flex items-center gap-2 rounded bg-[#E09F3E] px-4 py-2 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" />
                  Start MP4 Export
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
