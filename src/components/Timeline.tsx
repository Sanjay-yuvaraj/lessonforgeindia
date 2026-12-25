import React, { useMemo, useRef } from 'react';
import { Flag, Minus, Plus, Scissors, Maximize2 } from 'lucide-react';
import type {
  EditDecision,
  MediaAsset,
  OverlayItem,
  SilenceRegion,
  SubtitleCue,
  TimelineMarker,
} from '../types/studio';
import { formatTimecode } from '../utils/time';
import { buildClipSegments } from '../utils/timeline';

export type TimelineSelection =
  | { type: 'clip'; index: number; start: number; end: number }
  | { type: 'edit'; id: string }
  | { type: 'pause'; id: string }
  | { type: 'subtitle'; id: string }
  | { type: 'overlay'; id: string }
  | null;

interface TimelineProps {
  media: MediaAsset | null;
  currentTime: number;
  zoomPxPerSec: number;
  onZoomChange: (pxPerSec: number) => void;
  onSeek: (sourceTime: number) => void;
  splitPoints: number[];
  editDecisions: EditDecision[];
  pauses: SilenceRegion[];
  subtitles: SubtitleCue[];
  overlays: OverlayItem[];
  markers: TimelineMarker[];
  selection: TimelineSelection;
  onSelect: (sel: TimelineSelection) => void;
  onSplitAtPlayhead: () => void;
  onAddMarker: () => void;
}

export const Timeline: React.FC<TimelineProps> = ({
  media,
  currentTime,
  zoomPxPerSec,
  onZoomChange,
  onSeek,
  splitPoints,
  editDecisions,
  pauses,
  subtitles,
  overlays,
  markers,
  selection,
  onSelect,
  onSplitAtPlayhead,
  onAddMarker,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const duration = media?.durationSec || 0;
  const trackWidth = Math.max(680, Math.round(duration * zoomPxPerSec));

  const clips = useMemo(() => buildClipSegments(duration, splitPoints), [duration, splitPoints]);

  const tickStepSec = useMemo(() => {
    if (zoomPxPerSec >= 100) return 1;
    if (zoomPxPerSec >= 45) return 2;
    if (zoomPxPerSec >= 20) return 5;
    if (zoomPxPerSec >= 10) return 10;
    return 30;
  }, [zoomPxPerSec]);

  const ticks = useMemo(() => {
    if (duration <= 0) return [];
    const arr: number[] = [];
    for (let t = 0; t <= duration; t += tickStepSec) {
      arr.push(Number(t.toFixed(2)));
    }
    return arr;
  }, [duration, tickStepSec]);

  const timeFromClientX = (clientX: number, trackEl: HTMLElement): number => {
    const rect = trackEl.getBoundingClientRect();
    const x = Math.max(0, Math.min(trackWidth, clientX - rect.left));
    if (duration <= 0) return 0;
    return Number(((x / trackWidth) * duration).toFixed(3));
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!duration) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onSeek(timeFromClientX(e.clientX, e.currentTarget));
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || !duration) return;
    onSeek(timeFromClientX(e.clientX, e.currentTarget));
  };

  const handleRulerPointerUp = () => {
    draggingRef.current = false;
  };

  const handleFit = () => {
    if (!scrollRef.current || duration <= 0) return;
    const avail = Math.max(400, scrollRef.current.clientWidth - 130);
    onZoomChange(Math.max(8, Math.min(180, Math.floor(avail / duration))));
  };

  const playheadX = duration > 0 ? Math.min(trackWidth, (currentTime / duration) * trackWidth) : 0;

  return (
    <div className="flex flex-col border-t border-[#262B34] bg-[#111419] select-none shrink-0" data-testid="multitrack-timeline">
      {/* Timeline Toolbar */}
      <div className="flex items-center justify-between gap-4 border-b border-[#222730] px-3 py-1.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!media}
            onClick={onSplitAtPlayhead}
            title="Split clip at playhead (S)"
            className="inline-flex items-center gap-1.5 rounded border border-[#2A313D] bg-[#181C23] px-2.5 py-1 text-[11px] font-medium text-[#E8ECF2] hover:bg-[#232832] disabled:opacity-40 whitespace-nowrap"
          >
            <Scissors className="h-3 w-3 text-[#E09F3E]" />
            Split at Playhead
          </button>
          <button
            type="button"
            disabled={!media}
            onClick={onAddMarker}
            title="Add timeline marker at playhead (M)"
            className="inline-flex items-center gap-1.5 rounded border border-[#2A313D] bg-[#181C23] px-2.5 py-1 text-[11px] font-medium text-[#E8ECF2] hover:bg-[#232832] disabled:opacity-40 whitespace-nowrap"
          >
            <Flag className="h-3 w-3 text-[#9BA4B2]" />
            Marker
          </button>
          <span className="hidden md:inline text-[11px] text-[#6F7887] font-mono tabular-nums pl-2">
            {(() => {
              const cuts = editDecisions.filter((d) => d.approvalState === 'approved' && d.action === 'remove').length;
              const pCount = pauses.filter((p) => p.status === 'suggested').length;
              return `${cuts} approved ${cuts === 1 ? 'cut' : 'cuts'} · ${pCount} suggested ${pCount === 1 ? 'pause' : 'pauses'}`;
            })()}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Zoom out timeline"
            onClick={() => onZoomChange(Math.max(8, zoomPxPerSec - 15))}
            className="rounded p-1 text-[#9BA4B2] hover:bg-[#232832] hover:text-[#E8ECF2]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <input
            type="range"
            min={8}
            max={180}
            value={zoomPxPerSec}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            aria-label="Timeline zoom"
            className="w-24 accent-[#E09F3E]"
          />
          <button
            type="button"
            aria-label="Zoom in timeline"
            onClick={() => onZoomChange(Math.min(180, zoomPxPerSec + 15))}
            className="rounded p-1 text-[#9BA4B2] hover:bg-[#232832] hover:text-[#E8ECF2]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFit}
            title="Fit timeline to view"
            className="inline-flex items-center gap-1 rounded border border-[#2A313D] px-2 py-0.5 text-[11px] text-[#9BA4B2] hover:bg-[#232832] hover:text-[#E8ECF2]"
          >
            <Maximize2 className="h-3 w-3" />
            Fit
          </button>
        </div>
      </div>

      {/* Multitrack Scroll Area */}
      <div className="flex overflow-hidden h-[206px]">
        {/* Fixed Track Labels */}
        <div className="w-[104px] shrink-0 border-r border-[#222730] bg-[#14171C] flex flex-col">
          <div className="h-6 border-b border-[#222730] px-2.5 flex items-center text-[10px] font-medium text-[#6F7887]">
            Timecode
          </div>
          <div className="h-[56px] border-b border-[#20242C] px-2.5 flex items-center text-[11px] font-medium text-[#B8C0CC]">
            Video
          </div>
          <div className="h-[46px] border-b border-[#20242C] px-2.5 flex items-center text-[11px] font-medium text-[#B8C0CC]">
            Audio
          </div>
          <div className="h-[38px] border-b border-[#20242C] px-2.5 flex items-center text-[11px] font-medium text-[#B8C0CC]">
            Subtitles
          </div>
          <div className="h-[38px] px-2.5 flex items-center text-[11px] font-medium text-[#B8C0CC]">
            Overlays
          </div>
        </div>

        {/* Scrollable Tracks */}
        <div ref={scrollRef} className="relative flex-1 overflow-x-auto overflow-y-hidden bg-[#0E1013]">
          {!media ? (
            <div className="flex h-full items-center justify-center text-xs text-[#6F7887]">
              Upload a lesson recording in the Media panel to populate timeline tracks.
            </div>
          ) : (
            <div className="relative" style={{ width: `${trackWidth}px` }}>
              {/* Time Ruler + Markers */}
              <div
                className="relative h-6 border-b border-[#222730] bg-[#14171C] cursor-ew-resize"
                onPointerDown={handleRulerPointerDown}
                onPointerMove={handleRulerPointerMove}
                onPointerUp={handleRulerPointerUp}
                onPointerCancel={handleRulerPointerUp}
              >
                {ticks.map((t) => (
                  <div
                    key={t}
                    className="absolute top-0 bottom-0 border-l border-[#2B313C] pl-1 text-[10px] font-mono tabular-nums text-[#6F7887] pointer-events-none"
                    style={{ left: `${(t / duration) * trackWidth}px` }}
                  >
                    {formatTimecode(t, false)}
                  </div>
                ))}
                {markers.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSeek(m.timeSec);
                    }}
                    title={`${m.label} (${formatTimecode(m.timeSec)})`}
                    className="absolute top-0.5 z-10 h-4 w-2 -translate-x-1/2 rounded-b-sm bg-[#E09F3E] hover:bg-[#ECB054]"
                    style={{ left: `${(m.timeSec / duration) * trackWidth}px` }}
                    aria-label={`Jump to marker ${m.label}`}
                  />
                ))}
              </div>

              {/* Video Track */}
              <div className="relative h-[56px] border-b border-[#20242C] bg-[#12151A]">
                {clips.map((clip) => {
                  const left = (clip.start / duration) * trackWidth;
                  const width = Math.max(4, (clip.duration / duration) * trackWidth);
                  const isSelected =
                    selection?.type === 'clip' && selection.index === clip.index;
                  return (
                    <button
                      key={clip.index}
                      type="button"
                      onClick={() => onSelect({ type: 'clip', index: clip.index, start: clip.start, end: clip.end })}
                      className={`absolute top-1.5 bottom-1.5 overflow-hidden rounded-sm border text-left transition-colors ${
                        isSelected
                          ? 'border-[#E09F3E] ring-1 ring-[#E09F3E]/50'
                          : 'border-[#323A48] hover:border-[#4D586B]'
                      }`}
                      style={{ left: `${left}px`, width: `${width}px` }}
                      aria-label={`Select video clip ${clip.index + 1}`}
                    >
                      <div className="flex h-full w-full opacity-75">
                        {(media.filmstripDataUrls || []).slice(0, 12).map((src, i) => (
                          <img
                            key={i}
                            src={src}
                            alt=""
                            draggable={false}
                            className="h-full flex-1 object-cover min-w-0 pointer-events-none"
                          />
                        ))}
                      </div>
                      <span className="absolute left-1.5 bottom-0.5 rounded bg-black/75 px-1 text-[10px] font-mono text-[#E8ECF2] tabular-nums pointer-events-none">
                        Clip {clip.index + 1} · {clip.duration.toFixed(1)}s
                      </span>
                    </button>
                  );
                })}

                {/* Edit Decisions / Cuts overlay */}
                {editDecisions.map((ed) => {
                  const left = (ed.sourceIn / duration) * trackWidth;
                  const width = Math.max(6, ((ed.sourceOut - ed.sourceIn) / duration) * trackWidth);
                  if (ed.approvalState === 'rejected') return null;
                  const isApproved = ed.approvalState === 'approved' && ed.action === 'remove';
                  const isSelected = selection?.type === 'edit' && selection.id === ed.id;
                  return (
                    <button
                      key={ed.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect({ type: 'edit', id: ed.id });
                      }}
                      title={`${isApproved ? 'Approved Cut' : 'Suggested Edit'}: ${ed.reason}`}
                      className={`absolute top-1 bottom-1 z-10 rounded-sm border ${
                        isApproved
                          ? 'cut-hatch border-[#E05252]'
                          : 'pause-hatch border-[#E09F3E]/80 border-dashed'
                      } ${isSelected ? 'ring-2 ring-white/70' : ''}`}
                      style={{ left: `${left}px`, width: `${width}px` }}
                      aria-label={`${isApproved ? 'Approved cut' : 'Suggested edit'} from ${formatTimecode(ed.sourceIn)} to ${formatTimecode(ed.sourceOut)}`}
                    />
                  );
                })}
              </div>

              {/* Audio Track */}
              <div className="relative h-[46px] border-b border-[#20242C] bg-[#101318]">
                <div className="flex h-full w-full items-center gap-[1px] px-0.5 pointer-events-none">
                  {(media.waveformPeaks && media.waveformPeaks.length > 0
                    ? media.waveformPeaks
                    : Array.from({ length: 120 }, () => 0.1)
                  ).map((peak, idx) => (
                    <div
                      key={idx}
                      className="flex-1 rounded-sm bg-[#3C7B6E]/75"
                      style={{ height: `${Math.max(8, Math.round(peak * 86))}%` }}
                    />
                  ))}
                </div>
                {pauses.map((p) => {
                  if (p.status === 'rejected') return null;
                  const left = (p.start / duration) * trackWidth;
                  const width = Math.max(6, (p.duration / duration) * trackWidth);
                  const isApproved = p.status === 'approved';
                  const isSelected = selection?.type === 'pause' && selection.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelect({ type: 'pause', id: p.id })}
                      title={`Pause ${p.duration.toFixed(1)}s (${p.avgDb} dB) — ${p.status}`}
                      className={`absolute top-1 bottom-1 z-10 rounded-sm border ${
                        isApproved
                          ? 'cut-hatch border-[#E05252]'
                          : 'pause-hatch border-[#D99B26]'
                      } ${isSelected ? 'ring-2 ring-white/70' : ''}`}
                      style={{ left: `${left}px`, width: `${width}px` }}
                      aria-label={`Silence pause ${p.duration.toFixed(1)} seconds`}
                    />
                  );
                })}
              </div>

              {/* Subtitle Track */}
              <div className="relative h-[38px] border-b border-[#20242C] bg-[#12151A]">
                {subtitles.map((cue) => {
                  const left = (cue.start / duration) * trackWidth;
                  const width = Math.max(12, ((cue.end - cue.start) / duration) * trackWidth);
                  const isSelected = selection?.type === 'subtitle' && selection.id === cue.id;
                  return (
                    <button
                      key={cue.id}
                      type="button"
                      onClick={() => onSelect({ type: 'subtitle', id: cue.id })}
                      className={`absolute top-1.5 bottom-1.5 overflow-hidden rounded-sm border px-1.5 text-left text-[10px] truncate transition-colors ${
                        isSelected
                          ? 'border-[#E09F3E] bg-[#2D333D] text-[#E8ECF2]'
                          : 'border-[#333C4A] bg-[#1C232E] text-[#B8C0CC] hover:border-[#4B586C]'
                      }`}
                      style={{ left: `${left}px`, width: `${width}px` }}
                      title={cue.text}
                    >
                      {cue.text}
                    </button>
                  );
                })}
              </div>

              {/* Overlay Track */}
              <div className="relative h-[38px] bg-[#101318]">
                {overlays.map((ov) => {
                  const left = (ov.start / duration) * trackWidth;
                  const width = Math.max(14, ((ov.end - ov.start) / duration) * trackWidth);
                  const isSelected = selection?.type === 'overlay' && selection.id === ov.id;
                  return (
                    <button
                      key={ov.id}
                      type="button"
                      onClick={() => onSelect({ type: 'overlay', id: ov.id })}
                      className={`absolute top-1.5 bottom-1.5 overflow-hidden rounded-sm border px-1.5 text-left text-[10px] truncate transition-colors ${
                        isSelected
                          ? 'border-[#E09F3E] bg-[#3B2E1A] text-[#F5E4C3]'
                          : 'border-[#4A3B23] bg-[#272116] text-[#D8B884] hover:border-[#7B6134]'
                      }`}
                      style={{ left: `${left}px`, width: `${width}px` }}
                      title={`${ov.kind}: ${ov.text}`}
                    >
                      {ov.text || ov.kind}
                    </button>
                  );
                })}
              </div>

              {/* Playhead Line */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 z-20 w-[2px] bg-[#E09F3E]"
                style={{ left: `${playheadX}px` }}
              >
                <div className="h-3 w-3 -translate-x-[5px] bg-[#E09F3E] [clip-path:polygon(0_0,100%_0,50%_100%)]" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
