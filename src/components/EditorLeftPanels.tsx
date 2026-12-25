import React, { useRef, useState } from 'react';
import {
  Check,
  Download,
  FileAudio,
  Film,
  Loader2,
  Merge,
  Palette,
  Play,
  Plus,
  Scissors,
  Sparkles,
  Subtitles,
  Trash2,
  Type,
  Upload,
  VolumeX,
  X,
} from 'lucide-react';
import {
  LANGUAGE_OPTIONS,
  type EditDecision,
  type LanguageCode,
  type MediaAsset,
  type OverlayItem,
  type OverlayKind,
  type Project,
  type SilenceConfig,
  type SilenceRegion,
  type SubtitleCue,
  type SubtitleStyle,
  type SubtitleTemplateId,
  type TranscriptSegment,
} from '../types/studio';
import { SUBTITLE_TEMPLATES } from '../utils/subtitles';
import { createId, formatBytes, formatTimecode } from '../utils/time';

export type LeftPanelTab = 'media' | 'ai' | 'transcript' | 'subtitles' | 'text' | 'branding';

interface EditorLeftPanelsProps {
  activeTab: LeftPanelTab;
  onTabChange: (tab: LeftPanelTab) => void;
  project: Project;
  mediaAssets: MediaAsset[];
  activeMedia: MediaAsset | null;
  uploadProgress: number | null;
  uploadError: string | null;
  uploadWarning: string | null;
  transcript: TranscriptSegment[];
  editDecisions: EditDecision[];
  pauses: SilenceRegion[];
  silenceConfig: SilenceConfig;
  subtitles: SubtitleCue[];
  subtitleStyle: SubtitleStyle;
  overlays: OverlayItem[];
  currentTime: number;
  busyAction: string | null;
  aiStatusMessage: string | null;
  aiError: string | null;
  onUploadFile: (file: File) => void;
  onCreateTestRecording: () => void;
  onSelectMedia: (assetId: string) => void;
  onRemoveMedia: (assetId: string) => void;
  onUpdateSilenceConfig: (cfg: SilenceConfig) => void;
  onRunSilenceDetection: () => void;
  onRunTranscription: (lang: LanguageCode, mode: 'structured' | 'verbatim') => void;
  onRunAiSuggestions: () => void;
  onRunAiAnalysis: () => void;
  onSeek: (sourceTime: number) => void;
  onUpdatePauseStatus: (id: string, status: SilenceRegion['status']) => void;
  onUpdateEditStatus: (id: string, state: EditDecision['approvalState']) => void;
  onUpdateTranscriptSegment: (id: string, patch: Partial<TranscriptSegment>) => void;
  onAddTranscriptSegment: (text: string) => void;
  onSplitTranscriptSegment: (id: string) => void;
  onMergeTranscriptWithNext: (id: string) => void;
  onProposeCutFromSegment: (seg: TranscriptSegment) => void;
  onGenerateSubtitles: () => void;
  onApplySubtitleTemplate: (tpl: SubtitleTemplateId) => void;
  onAddSubtitleCue: () => void;
  onUpdateSubtitleCue: (id: string, patch: Partial<SubtitleCue>) => void;
  onDeleteSubtitleCue: (id: string) => void;
  onExportSrt: () => void;
  onExportVtt: () => void;
  onAddOverlay: (kind: OverlayKind, text: string, subtext?: string) => void;
  onUpdateBranding: (patch: Partial<Pick<Project, 'brandWatermark' | 'brandColor' | 'brandLogoDataUrl'>>) => void;
  onSelectOverlay: (id: string) => void;
  onDeleteOverlay: (id: string) => void;
}

const TABS: Array<{ id: LeftPanelTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'media', label: 'Media', icon: Film },
  { id: 'ai', label: 'AI Tools', icon: Sparkles },
  { id: 'transcript', label: 'Transcript', icon: FileAudio },
  { id: 'subtitles', label: 'Subtitles', icon: Subtitles },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'branding', label: 'Branding', icon: Palette },
];

export const EditorLeftPanels: React.FC<EditorLeftPanelsProps> = (props) => {
  const { activeTab, onTabChange, activeMedia } = props;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [dragActive, setDragActive] = useState(false);
  const [transcribeLang, setTranscribeLang] = useState<LanguageCode>(props.project.preferredLanguage);
  const [transcribeMode, setTranscribeMode] = useState<'structured' | 'verbatim'>('structured');
  const [manualLine, setManualLine] = useState('');
  const [newOverlayText, setNewOverlayText] = useState('');
  const [newOverlaySubtext, setNewOverlaySubtext] = useState('');

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) props.onUploadFile(file);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        props.onUpdateBranding({ brandLogoDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside className="flex w-[328px] shrink-0 border-r border-[#262B34] bg-[#14171C] overflow-hidden">
      {/* Slim Vertical Tab Rail */}
      <nav aria-label="Editor tool panels" className="w-[62px] shrink-0 border-r border-[#222730] bg-[#111419] flex flex-col py-2 gap-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-1 px-1 py-2.5 text-[10px] font-medium transition-colors ${
                active
                  ? 'bg-[#1D222B] text-[#E09F3E]'
                  : 'text-[#8C96A6] hover:bg-[#181C23] hover:text-[#E8ECF2]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate max-w-full">{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Panel Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* MEDIA PANEL */}
        {activeTab === 'media' && (
          <div className="space-y-4">
            <h2 className="text-xs font-semibold text-[#E8ECF2]">Media Library</h2>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`rounded border border-dashed p-4 text-center transition-colors ${
                dragActive
                  ? 'border-[#E09F3E] bg-[#E09F3E]/10'
                  : 'border-[#2F3642] bg-[#0E1013]'
              }`}
            >
              <Upload className="mx-auto h-5 w-5 text-[#9BA4B2] mb-2" />
              <p className="text-xs font-medium text-[#E8ECF2]">Drop lesson recording</p>
              <p className="text-[11px] text-[#6F7887] mt-0.5">MP4, MOV, WebM, MKV · Max 250 MB</p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp4,.mov,.webm,.mkv,video/*"
                aria-label="Upload video recording"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) props.onUploadFile(file);
                  e.target.value = '';
                }}
              />
              <div className="mt-3 flex flex-col gap-1.5">
                <button
                  type="button"
                  disabled={props.uploadProgress !== null}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full rounded bg-[#E09F3E] px-3 py-1.5 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] disabled:opacity-40"
                >
                  Choose Video File
                </button>
                <button
                  type="button"
                  disabled={props.uploadProgress !== null}
                  onClick={props.onCreateTestRecording}
                  className="w-full rounded border border-[#2A313D] px-3 py-1.5 text-[11px] font-medium text-[#B8C0CC] hover:bg-[#1B1F26] hover:text-[#E8ECF2] disabled:opacity-40"
                >
                  Create 10s Test Recording
                </button>
              </div>
            </div>

            {props.uploadProgress !== null && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] text-[#9BA4B2]">
                  <span>Analyzing video locally...</span>
                  <span className="font-mono tabular-nums">{props.uploadProgress}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded bg-[#262B34]">
                  <div
                    className="h-full bg-[#E09F3E] transition-all"
                    style={{ width: `${props.uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {props.uploadError && (
              <p className="rounded border border-[#E05252]/40 bg-[#E05252]/10 p-2.5 text-[11px] text-[#F3A5A5]">
                {props.uploadError}
              </p>
            )}
            {props.uploadWarning && (
              <p className="rounded border border-[#D99B26]/40 bg-[#D99B26]/10 p-2.5 text-[11px] text-[#F5DEAF]">
                {props.uploadWarning}
              </p>
            )}

            <div className="space-y-2">
              {props.mediaAssets.length === 0 ? (
                <p className="text-[11px] text-[#6F7887]">No recordings uploaded yet. Files stay on your device.</p>
              ) : (
                props.mediaAssets.map((asset) => {
                  const selected = asset.id === activeMedia?.id;
                  return (
                    <div
                      key={asset.id}
                      className={`rounded border p-2 transition-colors ${
                        selected
                          ? 'border-[#E09F3E] bg-[#1D222B]'
                          : 'border-[#262B34] bg-[#0E1013] hover:border-[#3A4352]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => props.onSelectMedia(asset.id)}
                        className="w-full text-left flex gap-2.5"
                      >
                        <div className="h-11 w-16 shrink-0 overflow-hidden rounded-sm bg-black">
                          {asset.thumbnailDataUrl && (
                            <img
                              src={asset.thumbnailDataUrl}
                              alt={asset.originalFilename}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium text-[#E8ECF2]">
                            {asset.originalFilename}
                          </div>
                          <div className="mt-0.5 text-[10px] font-mono tabular-nums text-[#9BA4B2]">
                            {formatTimecode(asset.durationSec, false)} · {asset.resolutionLabel} · {formatBytes(asset.sizeBytes)}
                          </div>
                        </div>
                      </button>
                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => props.onRemoveMedia(asset.id)}
                          className="inline-flex items-center gap-1 text-[10px] text-[#9BA4B2] hover:text-[#E05252]"
                        >
                          <Trash2 className="h-3 w-3" /> Remove
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* AI TOOLS & SILENCE DETECTION PANEL */}
        {activeTab === 'ai' && (
          <div className="space-y-4">
            <div>
              <h2 className="text-xs font-semibold text-[#E8ECF2]">AI Assistance</h2>
              <p className="text-[11px] text-[#6F7887] mt-0.5">
                AI suggests. You approve every edit.
              </p>
            </div>

            {props.aiStatusMessage && (
              <div className="flex items-center gap-2 rounded border border-[#2A313D] bg-[#0E1013] p-2.5 text-[11px] text-[#E8ECF2]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E09F3E] shrink-0" />
                <span>{props.aiStatusMessage}</span>
              </div>
            )}
            {props.aiError && (
              <p className="rounded border border-[#E05252]/40 bg-[#E05252]/10 p-2.5 text-[11px] text-[#F3A5A5]">
                {props.aiError}
              </p>
            )}

            {/* Transcription Block */}
            <div className="rounded border border-[#262B34] bg-[#0E1013] p-3 space-y-2.5">
              <div className="text-xs font-semibold text-[#E8ECF2]">1. Local Whisper Transcription</div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Transcription language"
                  value={transcribeLang}
                  onChange={(e) => setTranscribeLang(e.target.value as LanguageCode)}
                  className="rounded border border-[#2A313D] bg-[#14171C] px-2 py-1.5 text-[11px] text-[#E8ECF2]"
                >
                  {LANGUAGE_OPTIONS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Transcription mode"
                  value={transcribeMode}
                  onChange={(e) => setTranscribeMode(e.target.value as 'structured' | 'verbatim')}
                  className="rounded border border-[#2A313D] bg-[#14171C] px-2 py-1.5 text-[11px] text-[#E8ECF2]"
                >
                  <option value="structured">Segmented</option>
                  <option value="verbatim">Verbatim</option>
                </select>
              </div>
              <button
                type="button"
                disabled={!activeMedia || Boolean(props.busyAction)}
                onClick={() => props.onRunTranscription(transcribeLang, transcribeMode)}
                className="w-full rounded bg-[#E09F3E] px-3 py-1.5 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] disabled:opacity-40"
              >
                {props.busyAction === 'transcribe' ? 'Transcribing locally...' : 'Transcribe Offline (Whisper)'}
              </button>
              <p className="text-[10px] text-[#6F7887]">
                Runs locally in a Web Worker (WebGPU or WASM fallback). Nothing leaves your device. Manage models in Settings.
              </p>
            </div>

            {/* Silence Detection Block */}
            <div className="rounded border border-[#262B34] bg-[#0E1013] p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#E8ECF2]">
                <VolumeX className="h-3.5 w-3.5 text-[#D99B26]" />
                2. Silence Detection (Local)
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px] text-[#9BA4B2]">
                <label>
                  Min pause (s)
                  <input
                    type="number"
                    min={0.4}
                    max={10}
                    step={0.1}
                    value={props.silenceConfig.minPauseSec}
                    onChange={(e) =>
                      props.onUpdateSilenceConfig({
                        ...props.silenceConfig,
                        minPauseSec: Math.max(0.4, Number(e.target.value) || 1.2),
                      })
                    }
                    className="mt-0.5 w-full rounded border border-[#2A313D] bg-[#14171C] px-2 py-1 font-mono text-[#E8ECF2]"
                  />
                </label>
                <label>
                  Threshold (dB)
                  <input
                    type="number"
                    min={-60}
                    max={-10}
                    step={1}
                    value={props.silenceConfig.thresholdDb}
                    onChange={(e) =>
                      props.onUpdateSilenceConfig({
                        ...props.silenceConfig,
                        thresholdDb: Number(e.target.value) || -34,
                      })
                    }
                    className="mt-0.5 w-full rounded border border-[#2A313D] bg-[#14171C] px-2 py-1 font-mono text-[#E8ECF2]"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={!activeMedia || Boolean(props.busyAction)}
                onClick={props.onRunSilenceDetection}
                className="w-full rounded border border-[#2A313D] bg-[#1B1F26] px-3 py-1.5 text-xs font-medium text-[#E8ECF2] hover:bg-[#232832] disabled:opacity-40"
              >
                {props.busyAction === 'silence' ? 'Scanning Audio...' : 'Detect Long Pauses'}
              </button>
            </div>

            {/* AI Editing Suggestions Block */}
            <div className="rounded border border-[#262B34] bg-[#0E1013] p-3 space-y-2">
              <div className="text-xs font-semibold text-[#E8ECF2]">3. Edit Suggestions</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={props.transcript.length === 0 || Boolean(props.busyAction)}
                  onClick={props.onRunAiSuggestions}
                  className="rounded border border-[#2A313D] bg-[#1B1F26] px-2 py-1.5 text-[11px] font-medium text-[#E8ECF2] hover:bg-[#232832] disabled:opacity-40"
                >
                  Suggest Cuts
                </button>
                <button
                  type="button"
                  disabled={props.transcript.length === 0 || Boolean(props.busyAction)}
                  onClick={props.onRunAiAnalysis}
                  className="rounded border border-[#2A313D] bg-[#1B1F26] px-2 py-1.5 text-[11px] font-medium text-[#E8ECF2] hover:bg-[#232832] disabled:opacity-40"
                >
                  Analyze Lesson
                </button>
              </div>
            </div>

            {/* Pause Review Queue */}
            {props.pauses.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-[#9BA4B2]">
                  Detected Pauses ({props.pauses.length})
                </div>
                {props.pauses.map((p) => (
                  <div key={p.id} className="rounded border border-[#262B34] bg-[#0E1013] p-2.5 text-[11px] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[#E8ECF2] tabular-nums">
                        {formatTimecode(p.start)}–{formatTimecode(p.end)}
                      </span>
                      <span className="text-[#9BA4B2]">{p.duration.toFixed(1)}s · {p.status}</span>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => props.onSeek(Math.max(0, p.start - 0.4))}
                        className="rounded border border-[#2A313D] px-2 py-0.5 text-[10px] text-[#E8ECF2] hover:bg-[#232832]"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onUpdatePauseStatus(p.id, 'approved')}
                        className="rounded bg-[#E05252]/90 px-2 py-0.5 text-[10px] text-white hover:bg-[#E05252]"
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onUpdatePauseStatus(p.id, 'rejected')}
                        className="rounded border border-[#2A313D] px-2 py-0.5 text-[10px] text-[#B8C0CC] hover:bg-[#232832]"
                      >
                        Keep
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Edit Decision Review Queue */}
            {props.editDecisions.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-[#9BA4B2]">
                  Cut Proposals ({props.editDecisions.length})
                </div>
                {props.editDecisions.map((ed) => (
                  <div key={ed.id} className="rounded border border-[#262B34] bg-[#0E1013] p-2.5 text-[11px] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[#E09F3E] tabular-nums">
                        {formatTimecode(ed.sourceIn)}–{formatTimecode(ed.sourceOut)}
                      </span>
                      <span className="text-[#9BA4B2] capitalize">{ed.approvalState}</span>
                    </div>
                    <p className="text-[#E8ECF2]">{ed.reason}</p>
                    {ed.uncertaintyNote && <p className="text-[10px] text-[#6F7887]">{ed.uncertaintyNote}</p>}
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => props.onSeek(ed.sourceIn)}
                        className="inline-flex items-center gap-0.5 rounded border border-[#2A313D] px-2 py-0.5 text-[10px] text-[#E8ECF2]"
                      >
                        <Play className="h-2.5 w-2.5" /> Play
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onUpdateEditStatus(ed.id, 'approved')}
                        className="inline-flex items-center gap-0.5 rounded bg-[#E05252]/90 px-2 py-0.5 text-[10px] text-white"
                      >
                        <Check className="h-2.5 w-2.5" /> Cut
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onUpdateEditStatus(ed.id, 'rejected')}
                        className="inline-flex items-center gap-0.5 rounded border border-[#2A313D] px-2 py-0.5 text-[10px] text-[#B8C0CC]"
                      >
                        <X className="h-2.5 w-2.5" /> Keep
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TRANSCRIPT PANEL */}
        {activeTab === 'transcript' && (
          <div className="space-y-3">
            <h2 className="text-xs font-semibold text-[#E8ECF2]">Transcript Editor</h2>
            <p className="text-[10px] text-[#6F7887]">
              Editing words does not cut video. Use &ldquo;Propose Cut&rdquo; to mark a segment for removal.
            </p>

            {/* Manual add utterance */}
            <div className="flex gap-1.5">
              <input
                type="text"
                value={manualLine}
                onChange={(e) => setManualLine(e.target.value)}
                placeholder="Add caption line at playhead..."
                className="flex-1 rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1.5 text-[11px] text-[#E8ECF2] placeholder:text-[#5E6775]"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && manualLine.trim()) {
                    props.onAddTranscriptSegment(manualLine.trim());
                    setManualLine('');
                  }
                }}
              />
              <button
                type="button"
                aria-label="Add transcript line"
                onClick={() => {
                  if (!manualLine.trim()) return;
                  props.onAddTranscriptSegment(manualLine.trim());
                  setManualLine('');
                }}
                className="rounded bg-[#232832] px-2 py-1.5 text-[#E8ECF2] hover:bg-[#323A48]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {props.transcript.length === 0 ? (
              <div className="rounded border border-dashed border-[#2F3642] p-4 text-center text-[11px] text-[#6F7887]">
                No transcript yet. Use AI Tools → Generate Transcript, or type a segment above.
              </div>
            ) : (
              <div className="space-y-2.5">
                {props.transcript.map((seg, idx) => {
                  const isActive =
                    props.currentTime >= seg.start && props.currentTime <= seg.end;
                  return (
                    <div
                      key={seg.id}
                      className={`rounded border p-2.5 space-y-1.5 transition-colors ${
                        isActive
                          ? 'border-[#E09F3E] bg-[#1D222B]'
                          : 'border-[#262B34] bg-[#0E1013]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums">
                        <button
                          type="button"
                          onClick={() => props.onSeek(seg.start)}
                          className="text-[#E09F3E] hover:underline"
                        >
                          {formatTimecode(seg.start)} – {formatTimecode(seg.end)}
                        </button>
                        <span className="text-[#6F7887]">
                          {(seg.end - seg.start).toFixed(1)}s
                          {seg.uncertain ? ' · check' : ''}
                        </span>
                      </div>

                      <textarea
                        rows={2}
                        aria-label={`Transcript segment ${idx + 1}`}
                        value={seg.editedText ?? seg.text}
                        onChange={(e) =>
                          props.onUpdateTranscriptSegment(seg.id, { editedText: e.target.value })
                        }
                        className="w-full rounded border border-[#222730] bg-[#14171C] px-2 py-1 text-[11px] text-[#E8ECF2] focus:border-[#E09F3E] focus:outline-none resize-none"
                      />

                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => props.onSplitTranscriptSegment(seg.id)}
                          className="inline-flex items-center gap-0.5 rounded border border-[#2A313D] px-1.5 py-0.5 text-[10px] text-[#B8C0CC] hover:text-[#E8ECF2]"
                        >
                          <Scissors className="h-2.5 w-2.5" /> Split
                        </button>
                        {idx < props.transcript.length - 1 && (
                          <button
                            type="button"
                            onClick={() => props.onMergeTranscriptWithNext(seg.id)}
                            className="inline-flex items-center gap-0.5 rounded border border-[#2A313D] px-1.5 py-0.5 text-[10px] text-[#B8C0CC] hover:text-[#E8ECF2]"
                          >
                            <Merge className="h-2.5 w-2.5" /> Merge
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => props.onProposeCutFromSegment(seg)}
                          className="ml-auto rounded border border-[#E05252]/40 px-1.5 py-0.5 text-[10px] text-[#F08A8A] hover:bg-[#E05252]/10"
                        >
                          Propose Cut
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SUBTITLES PANEL */}
        {activeTab === 'subtitles' && (
          <div className="space-y-3">
            <h2 className="text-xs font-semibold text-[#E8ECF2]">Subtitle Editor</h2>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={props.transcript.length === 0}
                onClick={props.onGenerateSubtitles}
                className="rounded bg-[#E09F3E] px-2.5 py-1.5 text-[11px] font-semibold text-[#111317] hover:bg-[#ECB054] disabled:opacity-40"
              >
                From Transcript
              </button>
              <button
                type="button"
                disabled={!activeMedia}
                onClick={props.onAddSubtitleCue}
                className="rounded border border-[#2A313D] px-2.5 py-1.5 text-[11px] font-medium text-[#E8ECF2] hover:bg-[#1B1F26] disabled:opacity-40"
              >
                + Add Cue
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] text-[#9BA4B2]">Caption Template</div>
              <div className="grid grid-cols-2 gap-1">
                {(Object.keys(SUBTITLE_TEMPLATES) as SubtitleTemplateId[]).map((tplId) => (
                  <button
                    key={tplId}
                    type="button"
                    onClick={() => props.onApplySubtitleTemplate(tplId)}
                    className="rounded border border-[#2A313D] bg-[#0E1013] px-2 py-1 text-[10px] text-[#B8C0CC] hover:border-[#E09F3E] hover:text-[#E8ECF2]"
                  >
                    {SUBTITLE_TEMPLATES[tplId].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={props.subtitles.length === 0}
                onClick={props.onExportSrt}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-[#2A313D] px-2 py-1.5 text-[11px] text-[#E8ECF2] hover:bg-[#1B1F26] disabled:opacity-40"
              >
                <Download className="h-3 w-3" /> SRT
              </button>
              <button
                type="button"
                disabled={props.subtitles.length === 0}
                onClick={props.onExportVtt}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-[#2A313D] px-2 py-1.5 text-[11px] text-[#E8ECF2] hover:bg-[#1B1F26] disabled:opacity-40"
              >
                <Download className="h-3 w-3" /> VTT
              </button>
            </div>

            <div className="space-y-2">
              {props.subtitles.map((cue) => (
                <div key={cue.id} className="rounded border border-[#262B34] bg-[#0E1013] p-2 space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
                    <button
                      type="button"
                      onClick={() => props.onSeek(cue.start)}
                      className="text-[#E09F3E] hover:underline"
                    >
                      {formatTimecode(cue.start)} → {formatTimecode(cue.end)}
                    </button>
                    <button
                      type="button"
                      aria-label="Delete subtitle cue"
                      onClick={() => props.onDeleteSubtitleCue(cue.id)}
                      className="text-[#6F7887] hover:text-[#E05252]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={cue.text}
                    onChange={(e) => props.onUpdateSubtitleCue(cue.id, { text: e.target.value })}
                    className="w-full rounded border border-[#222730] bg-[#14171C] px-2 py-1 text-[11px] text-[#E8ECF2]"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TEXT & OVERLAYS PANEL */}
        {activeTab === 'text' && (
          <div className="space-y-3">
            <h2 className="text-xs font-semibold text-[#E8ECF2]">Educational Overlays</h2>
            <div className="space-y-2">
              <input
                type="text"
                value={newOverlayText}
                onChange={(e) => setNewOverlayText(e.target.value)}
                placeholder="Heading, formula, or key term..."
                className="w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-1.5 text-xs text-[#E8ECF2] placeholder:text-[#5E6775]"
              />
              <input
                type="text"
                value={newOverlaySubtext}
                onChange={(e) => setNewOverlaySubtext(e.target.value)}
                placeholder="Optional note or subtitle..."
                className="w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-1.5 text-[11px] text-[#B8C0CC] placeholder:text-[#5E6775]"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['title-card', 'Title Card', props.project.name],
                  ['chapter-heading', 'Chapter', 'Key Concept'],
                  ['formula', 'Formula', 'F = m · a'],
                  ['terminology', 'Key Term', 'Superposition'],
                  ['teacher-name', 'Teacher', props.project.teacherName],
                  ['subject-label', 'Subject', props.project.subject],
                  ['intro-screen', 'Intro Screen', props.project.name],
                  ['outro-screen', 'Outro Screen', 'Review & Practice'],
                ] as Array<[OverlayKind, string, string]>
              ).map(([kind, label, fallback]) => (
                <button
                  key={kind}
                  type="button"
                  disabled={!activeMedia}
                  onClick={() => {
                    props.onAddOverlay(
                      kind,
                      newOverlayText.trim() || fallback,
                      newOverlaySubtext.trim() || undefined
                    );
                    setNewOverlayText('');
                    setNewOverlaySubtext('');
                  }}
                  className="rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-1.5 text-[11px] text-[#E8ECF2] hover:border-[#E09F3E] disabled:opacity-40 text-left whitespace-nowrap truncate"
                >
                  + {label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5 pt-2">
              <div className="text-[11px] text-[#9BA4B2]">Active Overlays ({props.overlays.length})</div>
              {props.overlays.map((ov) => (
                <div
                  key={ov.id}
                  className="flex items-center justify-between gap-2 rounded border border-[#262B34] bg-[#0E1013] px-2.5 py-1.5 text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      props.onSelectOverlay(ov.id);
                      props.onSeek(ov.start);
                    }}
                    className="min-w-0 flex-1 text-left truncate text-[#E8ECF2] hover:text-[#E09F3E]"
                  >
                    {ov.text}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete overlay ${ov.text}`}
                    onClick={() => props.onDeleteOverlay(ov.id)}
                    className="text-[#6F7887] hover:text-[#E05252]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* BRANDING PANEL */}
        {activeTab === 'branding' && (
          <div className="space-y-4">
            <h2 className="text-xs font-semibold text-[#E8ECF2]">Channel Branding</h2>

            <label className="block text-[11px] text-[#9BA4B2]">
              Watermark Text
              <input
                type="text"
                value={props.project.brandWatermark || ''}
                onChange={(e) => props.onUpdateBranding({ brandWatermark: e.target.value })}
                placeholder="e.g., Prof. Nair Physics"
                className="mt-1 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
              />
            </label>

            <label className="block text-[11px] text-[#9BA4B2]">
              Brand Accent Color
              <input
                type="color"
                value={props.project.brandColor || '#E09F3E'}
                onChange={(e) => props.onUpdateBranding({ brandColor: e.target.value })}
                className="mt-1 h-8 w-full rounded border border-[#2A313D] bg-[#0E1013]"
              />
            </label>

            <div className="space-y-2">
              <div className="text-[11px] text-[#9BA4B2]">Custom Logo (PNG/JPG, max 2 MB)</div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleLogoUpload}
              />
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="w-full rounded border border-[#2A313D] bg-[#0E1013] px-3 py-1.5 text-xs text-[#E8ECF2] hover:bg-[#1B1F26]"
              >
                Upload Logo Image
              </button>
              {props.project.brandLogoDataUrl && (
                <div className="flex items-center justify-between rounded border border-[#262B34] bg-[#0E1013] p-2">
                  <img
                    src={props.project.brandLogoDataUrl}
                    alt="Channel logo preview"
                    className="h-8 max-w-[120px] object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => props.onUpdateBranding({ brandLogoDataUrl: undefined })}
                    className="text-[10px] text-[#9BA4B2] hover:text-[#E05252]"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!activeMedia}
              onClick={() =>
                props.onAddOverlay(
                  'watermark',
                  props.project.brandWatermark || props.project.teacherName
                )
              }
              className="w-full rounded bg-[#E09F3E] px-3 py-1.5 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] disabled:opacity-40"
            >
              Add Watermark to Timeline
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
