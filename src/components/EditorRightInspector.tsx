import React from 'react';
import { Check, Play, RotateCcw, Trash2, X } from 'lucide-react';
import type {
  AspectRatioPreset,
  EditDecision,
  MediaAsset,
  OverlayItem,
  SilenceRegion,
  SubtitleCue,
  SubtitleStyle,
} from '../types/studio';
import type { TimelineSelection } from './Timeline';
import { formatBytes, formatTimecode } from '../utils/time';

interface EditorRightInspectorProps {
  media: MediaAsset | null;
  aspectRatio: AspectRatioPreset;
  onAspectRatioChange: (ar: AspectRatioPreset) => void;
  selection: TimelineSelection;
  editDecisions: EditDecision[];
  pauses: SilenceRegion[];
  subtitles: SubtitleCue[];
  subtitleStyle: SubtitleStyle;
  overlays: OverlayItem[];
  onSeek: (sourceTime: number) => void;
  onAddManualCut: (sourceIn: number, sourceOut: number, reason: string) => void;
  onUpdateEditDecision: (id: string, patch: Partial<EditDecision>) => void;
  onDeleteEditDecision: (id: string) => void;
  onUpdatePauseStatus: (id: string, status: SilenceRegion['status']) => void;
  onUpdatePauseBounds: (id: string, start: number, end: number) => void;
  onUpdateSubtitle: (id: string, patch: Partial<SubtitleCue>) => void;
  onDeleteSubtitle: (id: string) => void;
  onUpdateSubtitleStyle: (patch: Partial<SubtitleStyle>) => void;
  onUpdateOverlay: (id: string, patch: Partial<OverlayItem>) => void;
  onDeleteOverlay: (id: string) => void;
  onOpenExport: () => void;
}

export const EditorRightInspector: React.FC<EditorRightInspectorProps> = ({
  media,
  aspectRatio,
  onAspectRatioChange,
  selection,
  editDecisions,
  pauses,
  subtitles,
  subtitleStyle,
  overlays,
  onSeek,
  onAddManualCut,
  onUpdateEditDecision,
  onDeleteEditDecision,
  onUpdatePauseStatus,
  onUpdatePauseBounds,
  onUpdateSubtitle,
  onDeleteSubtitle,
  onUpdateSubtitleStyle,
  onUpdateOverlay,
  onDeleteOverlay,
  onOpenExport,
}) => {
  const selectedEdit = selection?.type === 'edit' ? editDecisions.find((e) => e.id === selection.id) : null;
  const selectedPause = selection?.type === 'pause' ? pauses.find((p) => p.id === selection.id) : null;
  const selectedSub = selection?.type === 'subtitle' ? subtitles.find((s) => s.id === selection.id) : null;
  const selectedOverlay = selection?.type === 'overlay' ? overlays.find((o) => o.id === selection.id) : null;

  return (
    <aside className="w-[272px] shrink-0 border-l border-[#262B34] bg-[#14171C] flex flex-col overflow-hidden">
      <div className="border-b border-[#262B34] px-4 py-2.5 text-xs font-semibold text-[#E8ECF2]">
        Inspector
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
        {/* Selected Edit Decision */}
        {selectedEdit && (
          <div className="space-y-3">
            <div>
              <div className="text-[11px] font-medium text-[#E09F3E]">
                {selectedEdit.approvalState === 'approved' ? 'Approved Cut' : 'Proposed Edit'}
              </div>
              <p className="mt-1 text-[#E8ECF2] font-medium">{selectedEdit.reason}</p>
              {selectedEdit.uncertaintyNote && (
                <p className="mt-1 text-[11px] text-[#9BA4B2]">{selectedEdit.uncertaintyNote}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] text-[#9BA4B2]">
                In (sec)
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={media?.durationSec || 9999}
                  value={selectedEdit.sourceIn}
                  onChange={(e) =>
                    onUpdateEditDecision(selectedEdit.id, {
                      sourceIn: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1 font-mono text-[#E8ECF2] tabular-nums"
                />
              </label>
              <label className="text-[11px] text-[#9BA4B2]">
                Out (sec)
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={media?.durationSec || 9999}
                  value={selectedEdit.sourceOut}
                  onChange={(e) =>
                    onUpdateEditDecision(selectedEdit.id, {
                      sourceOut: Math.max(selectedEdit.sourceIn + 0.1, Number(e.target.value) || 0),
                    })
                  }
                  className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1 font-mono text-[#E8ECF2] tabular-nums"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onSeek(selectedEdit.sourceIn)}
                className="inline-flex items-center gap-1 rounded border border-[#2A313D] px-2.5 py-1.5 text-[11px] text-[#E8ECF2] hover:bg-[#232832]"
              >
                <Play className="h-3 w-3" /> Preview
              </button>
              <button
                type="button"
                onClick={() => onUpdateEditDecision(selectedEdit.id, { approvalState: 'approved' })}
                className="inline-flex items-center gap-1 rounded bg-[#E05252] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#C94444]"
              >
                <Check className="h-3 w-3" /> Approve Cut
              </button>
              <button
                type="button"
                onClick={() => onUpdateEditDecision(selectedEdit.id, { approvalState: 'rejected' })}
                className="inline-flex items-center gap-1 rounded border border-[#2A313D] px-2.5 py-1.5 text-[11px] text-[#B8C0CC] hover:bg-[#232832]"
              >
                <X className="h-3 w-3" /> Keep Video
              </button>
            </div>

            <button
              type="button"
              onClick={() => onDeleteEditDecision(selectedEdit.id)}
              className="inline-flex items-center gap-1 text-[11px] text-[#9BA4B2] hover:text-[#E05252]"
            >
              <Trash2 className="h-3 w-3" /> Remove decision
            </button>
          </div>
        )}

        {/* Selected Silence Pause */}
        {selectedPause && (
          <div className="space-y-3">
            <div>
              <div className="text-[11px] font-medium text-[#D99B26]">Detected Pause</div>
              <p className="mt-1 font-mono text-[#E8ECF2] tabular-nums">
                {formatTimecode(selectedPause.start)} → {formatTimecode(selectedPause.end)}
              </p>
              <p className="text-[11px] text-[#9BA4B2]">
                Duration: {selectedPause.duration.toFixed(2)}s · Avg level: {selectedPause.avgDb} dB
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] text-[#9BA4B2]">
                Start (sec)
                <input
                  type="number"
                  step={0.1}
                  value={selectedPause.start}
                  onChange={(e) =>
                    onUpdatePauseBounds(selectedPause.id, Number(e.target.value) || 0, selectedPause.end)
                  }
                  className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1 font-mono text-[#E8ECF2] tabular-nums"
                />
              </label>
              <label className="text-[11px] text-[#9BA4B2]">
                End (sec)
                <input
                  type="number"
                  step={0.1}
                  value={selectedPause.end}
                  onChange={(e) =>
                    onUpdatePauseBounds(selectedPause.id, selectedPause.start, Number(e.target.value) || 0)
                  }
                  className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1 font-mono text-[#E8ECF2] tabular-nums"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onSeek(Math.max(0, selectedPause.start - 0.5))}
                className="inline-flex items-center gap-1 rounded border border-[#2A313D] px-2.5 py-1.5 text-[11px] text-[#E8ECF2] hover:bg-[#232832]"
              >
                <Play className="h-3 w-3" /> Preview
              </button>
              <button
                type="button"
                onClick={() => onUpdatePauseStatus(selectedPause.id, 'approved')}
                className="rounded bg-[#E05252] px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-[#C94444]"
              >
                Remove Pause
              </button>
              <button
                type="button"
                onClick={() => onUpdatePauseStatus(selectedPause.id, 'rejected')}
                className="rounded border border-[#2A313D] px-2.5 py-1.5 text-[11px] text-[#B8C0CC] hover:bg-[#232832]"
              >
                Keep Pause
              </button>
            </div>
          </div>
        )}

        {/* Selected Clip */}
        {selection?.type === 'clip' && (
          <div className="space-y-3">
            <div className="text-[11px] font-medium text-[#E09F3E]">Selected Clip {selection.index + 1}</div>
            <div className="space-y-1 font-mono tabular-nums text-[#E8ECF2]">
              <p>In: {formatTimecode(selection.start)}</p>
              <p>Out: {formatTimecode(selection.end)}</p>
              <p className="text-[#9BA4B2]">Duration: {(selection.end - selection.start).toFixed(2)}s</p>
            </div>
            <button
              type="button"
              onClick={() =>
                onAddManualCut(selection.start, selection.end, `Removed Clip ${selection.index + 1}`)
              }
              className="w-full inline-flex items-center justify-center gap-1.5 rounded border border-[#E05252]/50 px-3 py-1.5 text-[11px] font-medium text-[#F08A8A] hover:bg-[#E05252]/10"
            >
              <Trash2 className="h-3 w-3" /> Remove Selected Clip
            </button>
          </div>
        )}

        {/* Selected Subtitle Cue */}
        {selectedSub && (
          <div className="space-y-3">
            <div className="text-[11px] font-medium text-[#E09F3E]">Subtitle Properties</div>
            <label className="block text-[11px] text-[#9BA4B2]">
              Caption Text
              <textarea
                rows={3}
                value={selectedSub.text}
                onChange={(e) => onUpdateSubtitle(selectedSub.id, { text: e.target.value })}
                className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] text-[#9BA4B2]">
                Start (sec)
                <input
                  type="number"
                  step={0.1}
                  value={selectedSub.start}
                  onChange={(e) =>
                    onUpdateSubtitle(selectedSub.id, { start: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1 font-mono text-[#E8ECF2] tabular-nums"
                />
              </label>
              <label className="text-[11px] text-[#9BA4B2]">
                End (sec)
                <input
                  type="number"
                  step={0.1}
                  value={selectedSub.end}
                  onChange={(e) =>
                    onUpdateSubtitle(selectedSub.id, { end: Math.max(selectedSub.start + 0.2, Number(e.target.value) || 0) })
                  }
                  className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1 font-mono text-[#E8ECF2] tabular-nums"
                />
              </label>
            </div>
            <div className="border-t border-[#262B34] pt-3 space-y-2.5">
              <div className="text-[11px] font-medium text-[#9BA4B2]">Global Subtitle Style</div>
              <label className="block text-[11px] text-[#9BA4B2]">
                Size ({subtitleStyle.fontSize}px)
                <input
                  type="range"
                  min={16}
                  max={38}
                  value={subtitleStyle.fontSize}
                  onChange={(e) => onUpdateSubtitleStyle({ fontSize: Number(e.target.value) })}
                  className="mt-1 w-full accent-[#E09F3E]"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] text-[#9BA4B2]">
                  Position
                  <select
                    value={subtitleStyle.position}
                    onChange={(e) =>
                      onUpdateSubtitleStyle({ position: e.target.value as SubtitleStyle['position'] })
                    }
                    className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1 text-[11px] text-[#E8ECF2]"
                  >
                    <option value="bottom">Bottom</option>
                    <option value="middle">Middle</option>
                    <option value="top">Top</option>
                  </select>
                </label>
                <label className="text-[11px] text-[#9BA4B2]">
                  Text Color
                  <input
                    type="color"
                    value={subtitleStyle.textColor}
                    onChange={(e) => onUpdateSubtitleStyle({ textColor: e.target.value })}
                    className="mt-1 h-7 w-full rounded border border-[#2A313D] bg-[#0E1013]"
                  />
                </label>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDeleteSubtitle(selectedSub.id)}
              className="inline-flex items-center gap-1 text-[11px] text-[#9BA4B2] hover:text-[#E05252]"
            >
              <Trash2 className="h-3 w-3" /> Delete cue
            </button>
          </div>
        )}

        {/* Selected Overlay */}
        {selectedOverlay && (
          <div className="space-y-3">
            <div className="text-[11px] font-medium text-[#E09F3E]">Overlay Properties</div>
            <label className="block text-[11px] text-[#9BA4B2]">
              Primary Text
              <input
                type="text"
                value={selectedOverlay.text}
                onChange={(e) => onUpdateOverlay(selectedOverlay.id, { text: e.target.value })}
                className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
              />
            </label>
            <label className="block text-[11px] text-[#9BA4B2]">
              Subtitle / Formula Note
              <input
                type="text"
                value={selectedOverlay.subtext || ''}
                onChange={(e) => onUpdateOverlay(selectedOverlay.id, { subtext: e.target.value })}
                className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] text-[#9BA4B2]">
                Start (sec)
                <input
                  type="number"
                  step={0.1}
                  value={selectedOverlay.start}
                  onChange={(e) =>
                    onUpdateOverlay(selectedOverlay.id, { start: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1 font-mono text-[#E8ECF2] tabular-nums"
                />
              </label>
              <label className="text-[11px] text-[#9BA4B2]">
                End (sec)
                <input
                  type="number"
                  step={0.1}
                  value={selectedOverlay.end}
                  onChange={(e) =>
                    onUpdateOverlay(selectedOverlay.id, {
                      end: Math.max(selectedOverlay.start + 0.3, Number(e.target.value) || 0),
                    })
                  }
                  className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1 font-mono text-[#E8ECF2] tabular-nums"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] text-[#9BA4B2]">
                Position
                <select
                  value={selectedOverlay.position}
                  onChange={(e) =>
                    onUpdateOverlay(selectedOverlay.id, {
                      position: e.target.value as OverlayItem['position'],
                    })
                  }
                  className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1 text-[11px] text-[#E8ECF2]"
                >
                  <option value="top-left">Top Left</option>
                  <option value="top-center">Top Center</option>
                  <option value="top-right">Top Right</option>
                  <option value="center">Center</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="bottom-center">Bottom Center</option>
                  <option value="bottom-right">Bottom Right</option>
                </select>
              </label>
              <label className="text-[11px] text-[#9BA4B2]">
                Font Size
                <input
                  type="number"
                  min={14}
                  max={64}
                  value={selectedOverlay.fontSize}
                  onChange={(e) =>
                    onUpdateOverlay(selectedOverlay.id, { fontSize: Number(e.target.value) || 24 })
                  }
                  className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1 font-mono text-[#E8ECF2]"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] text-[#9BA4B2]">
                Text Color
                <input
                  type="color"
                  value={selectedOverlay.textColor}
                  onChange={(e) => onUpdateOverlay(selectedOverlay.id, { textColor: e.target.value })}
                  className="mt-1 h-7 w-full rounded border border-[#2A313D] bg-[#0E1013]"
                />
              </label>
              <label className="text-[11px] text-[#9BA4B2]">
                Background
                <input
                  type="color"
                  value={selectedOverlay.bgColor}
                  onChange={(e) => onUpdateOverlay(selectedOverlay.id, { bgColor: e.target.value })}
                  className="mt-1 h-7 w-full rounded border border-[#2A313D] bg-[#0E1013]"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => onDeleteOverlay(selectedOverlay.id)}
              className="inline-flex items-center gap-1 text-[11px] text-[#9BA4B2] hover:text-[#E05252]"
            >
              <Trash2 className="h-3 w-3" /> Delete overlay
            </button>
          </div>
        )}

        {/* Default Inspector: Clip / Export Settings */}
        {!selection && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-[#9BA4B2]">Canvas Aspect Ratio</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['original', '16:9', '9:16', '4:5'] as AspectRatioPreset[]).map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => onAspectRatioChange(ar)}
                    className={`rounded border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                      aspectRatio === ar
                        ? 'border-[#E09F3E] bg-[#E09F3E]/15 text-[#E8ECF2]'
                        : 'border-[#2A313D] bg-[#0E1013] text-[#9BA4B2] hover:text-[#E8ECF2]'
                    }`}
                  >
                    {ar === 'original' ? 'Original' : ar}
                  </button>
                ))}
              </div>
            </div>

            {media ? (
              <div className="border-t border-[#262B34] pt-4 space-y-2">
                <div className="text-[11px] font-medium text-[#9BA4B2]">Source Recording</div>
                <p className="text-[#E8ECF2] font-medium break-all">{media.originalFilename}</p>
                <dl className="grid grid-cols-2 gap-y-1.5 text-[11px] font-mono tabular-nums">
                  <dt className="text-[#6F7887] font-sans">Resolution</dt>
                  <dd className="text-right text-[#E8ECF2]">
                    {media.width}×{media.height}
                  </dd>
                  <dt className="text-[#6F7887] font-sans">Duration</dt>
                  <dd className="text-right text-[#E8ECF2]">{formatTimecode(media.durationSec)}</dd>
                  <dt className="text-[#6F7887] font-sans">File Size</dt>
                  <dd className="text-right text-[#E8ECF2]">{formatBytes(media.sizeBytes)}</dd>
                  <dt className="text-[#6F7887] font-sans">Audio</dt>
                  <dd className="text-right text-[#E8ECF2]">{media.hasAudio ? 'Detected' : 'None'}</dd>
                </dl>
              </div>
            ) : (
              <p className="text-[#6F7887]">
                Select any clip, pause, edit suggestion, subtitle, or overlay on the timeline to inspect and customize it.
              </p>
            )}

            <div className="border-t border-[#262B34] pt-4">
              <button
                type="button"
                disabled={!media}
                onClick={onOpenExport}
                className="w-full rounded bg-[#E09F3E] px-3 py-2 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] disabled:opacity-40"
              >
                Open Export Settings
              </button>
              <p className="mt-2 flex items-center gap-1.5 text-[10px] text-[#6F7887]">
                <RotateCcw className="h-3 w-3 shrink-0" />
                Non-destructive: original media file is never altered.
              </p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
