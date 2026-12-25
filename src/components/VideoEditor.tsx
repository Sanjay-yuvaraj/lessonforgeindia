import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Download,
  Pause,
  Play,
  Redo2,
  SkipBack,
  SkipForward,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AspectRatioPreset,
  EditorMode,
  EditDecision,
  LanguageCode,
  MediaAsset,
  OverlayItem,
  OverlayKind,
  Project,
  ProjectWorkspaceData,
  SilenceConfig,
  SilenceRegion,
  SubtitleCue,
  SubtitleStyle,
  SubtitleTemplateId,
  TranscriptSegment,
} from '../types/studio';
import { formatTimecode } from '../utils/time';
import {
  canSplitAtSourceTime,
  computeKeptRanges,
  findActiveCutAt,
  getApprovedCutRanges,
  getEditedDuration,
  sourceToTimeline,
} from '../utils/timeline';
import { findActiveSubtitle } from '../utils/subtitles';
import { EditorLeftPanels, type LeftPanelTab } from './EditorLeftPanels';
import { EditorRightInspector } from './EditorRightInspector';
import { Timeline, type TimelineSelection } from './Timeline';

interface VideoEditorProps {
  workspace: ProjectWorkspaceData;
  sourceBlob: Blob | null;
  saveStatus: 'saved' | 'saving' | 'error';
  canUndo: boolean;
  canRedo: boolean;
  uploadProgress: number | null;
  uploadError: string | null;
  uploadWarning: string | null;
  busyAction: string | null;
  aiStatusMessage: string | null;
  aiError: string | null;
  onBackDashboard: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenExport: () => void;
  onUploadFile: (file: File) => void;
  onCreateTestRecording: () => void;
  onSelectMedia: (assetId: string) => void;
  onRemoveMedia: (assetId: string) => void;
  onUpdateSilenceConfig: (cfg: SilenceConfig) => void;
  onRunSilenceDetection: () => void;
  onRunTranscription: (lang: LanguageCode, mode: 'structured' | 'verbatim') => void;
  onRunAiSuggestions: () => void;
  onRunAiAnalysis: () => void;
  onUpdateAspectRatio: (ar: AspectRatioPreset) => void;
  onAddManualCut: (sourceIn: number, sourceOut: number, reason: string) => void;
  onUpdateEditDecision: (id: string, patch: Partial<EditDecision>) => void;
  onDeleteEditDecision: (id: string) => void;
  onUpdatePauseStatus: (id: string, status: SilenceRegion['status']) => void;
  onUpdatePauseBounds: (id: string, start: number, end: number) => void;
  onUpdateTranscriptSegment: (id: string, patch: Partial<TranscriptSegment>) => void;
  onAddTranscriptSegment: (text: string, timeSec: number) => void;
  onSplitTranscriptSegment: (id: string) => void;
  onMergeTranscriptWithNext: (id: string) => void;
  onProposeCutFromSegment: (seg: TranscriptSegment) => void;
  onGenerateSubtitles: () => void;
  onApplySubtitleTemplate: (tpl: SubtitleTemplateId) => void;
  onAddSubtitleCue: (timeSec: number) => void;
  onUpdateSubtitleCue: (id: string, patch: Partial<SubtitleCue>) => void;
  onDeleteSubtitleCue: (id: string) => void;
  onUpdateSubtitleStyle: (patch: Partial<SubtitleStyle>) => void;
  onExportSrt: () => void;
  onExportVtt: () => void;
  onAddOverlay: (kind: OverlayKind, text: string, timeSec: number, subtext?: string) => void;
  onUpdateOverlay: (id: string, patch: Partial<OverlayItem>) => void;
  onDeleteOverlay: (id: string) => void;
  onAddMarker: (timeSec: number) => void;
  onUpdateBranding: (patch: Partial<Pick<Project, 'brandWatermark' | 'brandColor' | 'brandLogoDataUrl'>>) => void;
}

const POSITION_CLASSES: Record<OverlayItem['position'], string> = {
  'top-left': 'top-4 left-4 text-left',
  'top-center': 'top-4 left-1/2 -translate-x-1/2 text-center',
  'top-right': 'top-4 right-4 text-right',
  center: 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center',
  'bottom-left': 'bottom-16 left-4 text-left',
  'bottom-center': 'bottom-16 left-1/2 -translate-x-1/2 text-center',
  'bottom-right': 'bottom-16 right-4 text-right',
};

export const VideoEditor: React.FC<VideoEditorProps> = (props) => {
  const { workspace, sourceBlob } = props;
  const videoRef = useRef<HTMLVideoElement>(null);

  const [leftTab, setLeftTab] = useState<LeftPanelTab>('media');
  const [mode, setMode] = useState<EditorMode>('advanced');
  const [zoomPxPerSec, setZoomPxPerSec] = useState(48);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [previewSkipCuts, setPreviewSkipCuts] = useState(true);
  const [selection, setSelection] = useState<TimelineSelection>(null);
  const [splitPoints, setSplitPoints] = useState<number[]>([]);
  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);

  const activeMedia: MediaAsset | null = useMemo(
    () =>
      workspace.mediaAssets.find((m) => m.id === workspace.project.activeMediaId) ||
      workspace.mediaAssets[0] ||
      null,
    [workspace.mediaAssets, workspace.project.activeMediaId]
  );

  // Auto-fit timeline zoom when a recording is loaded so tracks fill the viewport
  useEffect(() => {
    if (!activeMedia?.durationSec || activeMedia.durationSec <= 0) return;
    const fitPx = Math.round(Math.max(12, Math.min(140, 1280 / activeMedia.durationSec)));
    setZoomPxPerSec(fitPx);
  }, [activeMedia?.id, activeMedia?.durationSec]);

  // Manage object URLs responsibly (revoke previous on change/unmount)
  useEffect(() => {
    if (!sourceBlob) {
      setVideoObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(sourceBlob);
    setVideoObjectUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [sourceBlob]);

  const approvedCuts = useMemo(
    () => getApprovedCutRanges(workspace.editDecisions, activeMedia?.durationSec || 0),
    [workspace.editDecisions, activeMedia?.durationSec]
  );

  const keptRanges = useMemo(
    () => computeKeptRanges(activeMedia?.durationSec || 0, workspace.editDecisions),
    [workspace.editDecisions, activeMedia?.durationSec]
  );

  const editedDuration = useMemo(() => getEditedDuration(keptRanges), [keptRanges]);
  const editedPlayhead = useMemo(
    () => sourceToTimeline(currentTime, keptRanges),
    [currentTime, keptRanges]
  );

  const activeSubtitle = useMemo(
    () => findActiveSubtitle(workspace.subtitles, currentTime),
    [workspace.subtitles, currentTime]
  );

  const activeOverlays = useMemo(
    () => workspace.overlays.filter((ov) => currentTime >= ov.start && currentTime <= ov.end),
    [workspace.overlays, currentTime]
  );

  const seekTo = (sourceTime: number) => {
    const clamped = Math.max(0, Math.min(activeMedia?.durationSec || 0, sourceTime));
    setCurrentTime(clamped);
    if (videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v || !videoObjectUrl) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  const handleSplitAtPlayhead = () => {
    if (!activeMedia) return;
    if (!canSplitAtSourceTime(currentTime, activeMedia.durationSec, splitPoints)) return;
    setSplitPoints((prev) => [...prev, Number(currentTime.toFixed(2))].sort((a, b) => a - b));
  };

  // Skip approved cut ranges live during edited preview playback
  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime;
    if (previewSkipCuts && !v.paused) {
      const cut = findActiveCutAt(t, approvedCuts);
      if (cut) {
        if (cut.end < (activeMedia?.durationSec || 0) - 0.05) {
          v.currentTime = cut.end;
          setCurrentTime(cut.end);
          return;
        } else {
          v.pause();
          return;
        }
      }
    }
    setCurrentTime(t);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        props.onAddMarker(currentTime);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) props.onRedo();
        else props.onUndo();
      } else if (e.key === 'ArrowLeft') {
        seekTo(currentTime - 1);
      } else if (e.key === 'ArrowRight') {
        seekTo(currentTime + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const aspectClass =
    workspace.project.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-full'
      : workspace.project.aspectRatio === '4:5'
      ? 'aspect-[4/5] max-h-full'
      : workspace.project.aspectRatio === '16:9'
      ? 'aspect-video w-full max-w-[920px]'
      : 'aspect-video w-full max-w-[920px]';

  const subPositionClass =
    workspace.subtitleStyle.position === 'top'
      ? 'top-5'
      : workspace.subtitleStyle.position === 'middle'
      ? 'top-1/2 -translate-y-1/2'
      : 'bottom-5';

  return (
    <div className="flex h-full flex-col bg-[#0E1013] overflow-hidden" data-testid="video-editor">
      {/* Top Editor Toolbar */}
      <header className="flex items-center justify-between gap-4 border-b border-[#262B34] bg-[#14171C] px-4 py-2 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={props.onBackDashboard}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[#9BA4B2] hover:bg-[#232832] hover:text-[#E8ECF2] shrink-0"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Studio
          </button>
          <span className="h-4 w-px bg-[#262B34]" aria-hidden="true" />
          <h1 className="truncate text-sm font-semibold text-[#E8ECF2]">{workspace.project.name}</h1>
          <span className="hidden sm:inline text-[11px] text-[#6F7887] whitespace-nowrap">
            {props.saveStatus === 'saving'
              ? 'Saving...'
              : props.saveStatus === 'error'
              ? 'Save failed'
              : 'Saved locally'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-0.5 rounded bg-[#0E1013] p-0.5 border border-[#262B34]">
            <button
              type="button"
              onClick={() => setMode('simple')}
              className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                mode === 'simple' ? 'bg-[#232832] text-[#E8ECF2]' : 'text-[#8C96A6] hover:text-[#E8ECF2]'
              }`}
            >
              Simple
            </button>
            <button
              type="button"
              onClick={() => setMode('advanced')}
              className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                mode === 'advanced' ? 'bg-[#232832] text-[#E8ECF2]' : 'text-[#8C96A6] hover:text-[#E8ECF2]'
              }`}
            >
              Advanced
            </button>
          </div>

          <button
            type="button"
            disabled={!props.canUndo}
            onClick={props.onUndo}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            className="rounded border border-[#2A313D] p-1.5 text-[#B8C0CC] hover:bg-[#232832] hover:text-[#E8ECF2] disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!props.canRedo}
            onClick={props.onRedo}
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
            className="rounded border border-[#2A313D] p-1.5 text-[#B8C0CC] hover:bg-[#232832] hover:text-[#E8ECF2] disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPreviewSkipCuts((v) => !v)}
            className={`hidden sm:inline-flex rounded border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap ${
              previewSkipCuts
                ? 'border-[#2EB67D]/50 bg-[#2EB67D]/10 text-[#9CE3C5]'
                : 'border-[#2A313D] text-[#9BA4B2] hover:text-[#E8ECF2]'
            }`}
          >
            {previewSkipCuts ? 'Preview: Cuts Applied' : 'Preview: Raw Source'}
          </button>
          <button
            type="button"
            disabled={!activeMedia}
            onClick={props.onOpenExport}
            className="inline-flex items-center gap-1.5 rounded bg-[#E09F3E] px-3 py-1.5 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export MP4
          </button>
        </div>
      </header>

      {/* Main Middle Area */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <EditorLeftPanels
          activeTab={leftTab}
          onTabChange={setLeftTab}
          project={workspace.project}
          mediaAssets={workspace.mediaAssets}
          activeMedia={activeMedia}
          uploadProgress={props.uploadProgress}
          uploadError={props.uploadError}
          uploadWarning={props.uploadWarning}
          transcript={workspace.transcript}
          editDecisions={workspace.editDecisions}
          pauses={workspace.pauses}
          silenceConfig={workspace.silenceConfig}
          subtitles={workspace.subtitles}
          subtitleStyle={workspace.subtitleStyle}
          overlays={workspace.overlays}
          currentTime={currentTime}
          busyAction={props.busyAction}
          aiStatusMessage={props.aiStatusMessage}
          aiError={props.aiError}
          onUploadFile={props.onUploadFile}
          onCreateTestRecording={props.onCreateTestRecording}
          onSelectMedia={props.onSelectMedia}
          onRemoveMedia={props.onRemoveMedia}
          onUpdateSilenceConfig={props.onUpdateSilenceConfig}
          onRunSilenceDetection={props.onRunSilenceDetection}
          onRunTranscription={props.onRunTranscription}
          onRunAiSuggestions={props.onRunAiSuggestions}
          onRunAiAnalysis={props.onRunAiAnalysis}
          onSeek={seekTo}
          onUpdatePauseStatus={props.onUpdatePauseStatus}
          onUpdateEditStatus={props.onUpdateEditDecision ? (id, st) => props.onUpdateEditDecision(id, { approvalState: st }) : () => {}}
          onUpdateTranscriptSegment={props.onUpdateTranscriptSegment}
          onAddTranscriptSegment={(text) => props.onAddTranscriptSegment(text, currentTime)}
          onSplitTranscriptSegment={props.onSplitTranscriptSegment}
          onMergeTranscriptWithNext={props.onMergeTranscriptWithNext}
          onProposeCutFromSegment={props.onProposeCutFromSegment}
          onGenerateSubtitles={props.onGenerateSubtitles}
          onApplySubtitleTemplate={props.onApplySubtitleTemplate}
          onAddSubtitleCue={() => props.onAddSubtitleCue(currentTime)}
          onUpdateSubtitleCue={props.onUpdateSubtitleCue}
          onDeleteSubtitleCue={props.onDeleteSubtitleCue}
          onExportSrt={props.onExportSrt}
          onExportVtt={props.onExportVtt}
          onAddOverlay={(kind, text, subtext) => props.onAddOverlay(kind, text, currentTime, subtext)}
          onUpdateBranding={props.onUpdateBranding}
          onSelectOverlay={(id) => setSelection({ type: 'overlay', id })}
          onDeleteOverlay={props.onDeleteOverlay}
        />

        {/* Centre Video Preview Stage */}
        <section className="flex flex-1 flex-col min-w-0 bg-[#0A0C0F]">
          <div className="flex flex-1 items-center justify-center p-4 min-h-0 overflow-hidden">
            <div className={`relative flex items-center justify-center overflow-hidden rounded bg-black border border-[#222730] ${aspectClass}`}>
              {videoObjectUrl ? (
                <>
                  <video
                    ref={videoRef}
                    src={videoObjectUrl}
                    muted={muted}
                    playsInline
                    onTimeUpdate={handleTimeUpdate}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => setIsPlaying(false)}
                    onClick={togglePlay}
                    className="h-full w-full object-contain cursor-pointer"
                  />

                  {/* Live Educational Overlays */}
                  {activeOverlays.map((ov) => (
                    <div
                      key={ov.id}
                      className={`pointer-events-none absolute z-10 max-w-[80%] rounded px-3.5 py-2 shadow-lg ${POSITION_CLASSES[ov.position]}`}
                      style={{
                        backgroundColor: ov.bgColor,
                        color: ov.textColor,
                        opacity: ov.bgOpacity > 0 ? 0.94 : 1,
                        fontSize: `${Math.min(34, Math.max(12, Math.round(ov.fontSize * 0.72)))}px`,
                      }}
                    >
                      <div className="font-semibold leading-snug">{ov.text}</div>
                      {ov.subtext && (
                        <div className="mt-0.5 text-[0.7em] opacity-85">{ov.subtext}</div>
                      )}
                    </div>
                  ))}

                  {/* Live Logo Watermark */}
                  {workspace.project.brandLogoDataUrl && (
                    <img
                      src={workspace.project.brandLogoDataUrl}
                      alt="Brand watermark"
                      className="pointer-events-none absolute top-3 right-3 z-10 h-8 max-w-[100px] object-contain opacity-85"
                    />
                  )}

                  {/* Live Subtitle Caption */}
                  {activeSubtitle && (
                    <div
                      className={`pointer-events-none absolute left-1/2 z-20 max-w-[88%] -translate-x-1/2 rounded px-3 py-1.5 text-center leading-snug ${subPositionClass}`}
                      style={{
                        color: workspace.subtitleStyle.textColor,
                        backgroundColor: `rgba(14,16,19,${workspace.subtitleStyle.bgOpacity})`,
                        fontSize: `${Math.max(13, Math.round(workspace.subtitleStyle.fontSize * 0.72))}px`,
                        textShadow: workspace.subtitleStyle.shadow
                          ? '0 2px 6px rgba(0,0,0,0.85)'
                          : 'none',
                      }}
                    >
                      {activeSubtitle.text}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center justify-center p-8 text-center">
                  <p className="text-sm font-medium text-[#E8ECF2]">Ready to edit your lesson</p>
                  <p className="mt-1 text-xs text-[#6F7887] max-w-sm">
                    Upload a recording in the Media panel or click &ldquo;Create 10s Test Recording&rdquo; to try editing immediately.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Transport Bar */}
          <div className="flex items-center justify-between gap-4 border-t border-[#222730] bg-[#14171C] px-4 py-2 shrink-0">
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
              <span className="text-[#E8ECF2]">{formatTimecode(previewSkipCuts ? editedPlayhead : currentTime)}</span>
              <span className="text-[#6F7887]">/</span>
              <span className="text-[#9BA4B2]">
                {formatTimecode(previewSkipCuts ? editedDuration : activeMedia?.durationSec || 0)}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!videoObjectUrl}
                onClick={() => seekTo(currentTime - 5)}
                aria-label="Step back 5 seconds"
                className="rounded p-1.5 text-[#B8C0CC] hover:bg-[#232832] hover:text-[#E8ECF2] disabled:opacity-35"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={!videoObjectUrl}
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause video' : 'Play video'}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E09F3E] text-[#111317] hover:bg-[#ECB054] disabled:opacity-35"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
              </button>
              <button
                type="button"
                disabled={!videoObjectUrl}
                onClick={() => seekTo(currentTime + 5)}
                aria-label="Step forward 5 seconds"
                className="rounded p-1.5 text-[#B8C0CC] hover:bg-[#232832] hover:text-[#E8ECF2] disabled:opacity-35"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute preview' : 'Mute preview'}
                className="rounded p-1.5 text-[#9BA4B2] hover:bg-[#232832] hover:text-[#E8ECF2]"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <select
                aria-label="Playback speed"
                value={playbackRate}
                onChange={(e) => {
                  const rate = Number(e.target.value);
                  setPlaybackRate(rate);
                  if (videoRef.current) videoRef.current.playbackRate = rate;
                }}
                className="rounded border border-[#2A313D] bg-[#0E1013] px-1.5 py-1 font-mono text-[11px] text-[#E8ECF2]"
              >
                <option value={0.75}>0.75×</option>
                <option value={1}>1×</option>
                <option value={1.25}>1.25×</option>
                <option value={1.5}>1.5×</option>
                <option value={2}>2×</option>
              </select>
            </div>
          </div>
        </section>

        {/* Right Inspector (hidden in Simple mode for calm teaching workflow) */}
        {mode === 'advanced' && (
          <EditorRightInspector
            media={activeMedia}
            aspectRatio={workspace.project.aspectRatio}
            onAspectRatioChange={props.onUpdateAspectRatio}
            selection={selection}
            editDecisions={workspace.editDecisions}
            pauses={workspace.pauses}
            subtitles={workspace.subtitles}
            subtitleStyle={workspace.subtitleStyle}
            overlays={workspace.overlays}
            onSeek={seekTo}
            onAddManualCut={props.onAddManualCut}
            onUpdateEditDecision={props.onUpdateEditDecision}
            onDeleteEditDecision={props.onDeleteEditDecision}
            onUpdatePauseStatus={props.onUpdatePauseStatus}
            onUpdatePauseBounds={props.onUpdatePauseBounds}
            onUpdateSubtitle={props.onUpdateSubtitleCue}
            onDeleteSubtitle={props.onDeleteSubtitleCue}
            onUpdateSubtitleStyle={props.onUpdateSubtitleStyle}
            onUpdateOverlay={props.onUpdateOverlay}
            onDeleteOverlay={props.onDeleteOverlay}
            onOpenExport={props.onOpenExport}
          />
        )}
      </div>

      {/* Bottom Multitrack Timeline */}
      <Timeline
        media={activeMedia}
        currentTime={currentTime}
        zoomPxPerSec={zoomPxPerSec}
        onZoomChange={setZoomPxPerSec}
        onSeek={seekTo}
        splitPoints={splitPoints}
        editDecisions={workspace.editDecisions}
        pauses={workspace.pauses}
        subtitles={workspace.subtitles}
        overlays={workspace.overlays}
        markers={workspace.markers}
        selection={selection}
        onSelect={setSelection}
        onSplitAtPlayhead={handleSplitAtPlayhead}
        onAddMarker={() => props.onAddMarker(currentTime)}
      />
    </div>
  );
};
