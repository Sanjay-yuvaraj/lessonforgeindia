import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderKanban, LayoutDashboard, Plus, Settings, Sparkles, Video } from 'lucide-react';
import {
  DEFAULT_SILENCE_CONFIG,
  type ChapterItem,
  type EditDecision,
  type ExportRecord,
  type LanguageCode,
  type MediaAsset,
  type OverlayItem,
  type OverlayKind,
  type Project,
  type ProjectWorkspaceData,
  type SilenceConfig,
  type SilenceRegion,
  type StorageEstimateInfo,
  type SubjectOption,
  type SubtitleCue,
  type SubtitleStyle,
  type SubtitleTemplateId,
  type TranscriptSegment,
} from './types/studio';
import { createEmptyWorkspace, storageAdapter } from './services/storage';
import { extractVideoMetadata } from './services/mediaMetadata';
import { decodeAudioFromBlob, runSilenceDetectionOnBlob } from './services/audioAnalysis';
import { detectBrowserCapabilities, type BrowserCapabilities } from './services/capabilities';
import { DEFAULT_WHISPER_MODEL_ID, inspectCachedModels } from './services/modelCatalog';
import {
  createHistory,
  computeKeptRanges,
  pushHistory,
  redoHistory,
  undoHistory,
  type HistoryStack,
} from './utils/timeline';
import {
  exportSubtitlesToSrt,
  exportSubtitlesToVtt,
  generateSubtitlesFromTranscript,
  SUBTITLE_TEMPLATES,
} from './utils/subtitles';
import { validateVideoFile } from './utils/validation';
import { createId, sanitizeFilename } from './utils/time';
import { DashboardView } from './components/DashboardView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const ProjectsView = lazy(() =>
  import('./components/ProjectsView').then((m) => ({ default: m.ProjectsView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const AiToolsView = lazy(() =>
  import('./components/AiToolsView').then((m) => ({ default: m.AiToolsView }))
);
const VideoEditor = lazy(() =>
  import('./components/VideoEditor').then((m) => ({ default: m.VideoEditor }))
);
const ProjectModal = lazy(() =>
  import('./components/ProjectModal').then((m) => ({ default: m.ProjectModal }))
);
const ExportModal = lazy(() =>
  import('./components/ExportModal').then((m) => ({ default: m.ExportModal }))
);

function RouteLoadingFallback({ label }: { label: string }) {
  return (
    <div className="flex h-full min-h-[240px] items-center justify-center px-6 text-xs text-[#9BA4B2]">
      Loading {label}...
    </div>
  );
}

type NavView = 'dashboard' | 'projects' | 'editor' | 'ai-tools' | 'settings';

const MODEL_PREF_KEY = 'lessonforge_whisper_model';

const NAV_ITEMS: Array<{ id: NavView; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'projects', label: 'My Projects', icon: FolderKanban },
  { id: 'editor', label: 'Video Editor', icon: Video },
  { id: 'ai-tools', label: 'AI Tools', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [nav, setNav] = useState<NavView>('dashboard');
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadingBoot, setLoadingBoot] = useState(true);
  const [storageInfo, setStorageInfo] = useState<StorageEstimateInfo>({
    usageBytes: 0,
    quotaBytes: 0,
    supported: false,
    opfsSupported: false,
  });
  const [capabilities, setCapabilities] = useState<BrowserCapabilities | null>(null);
  const [cachedModelCount, setCachedModelCount] = useState<number>(0);
  const [selectedModelId, setSelectedModelId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(MODEL_PREF_KEY) || DEFAULT_WHISPER_MODEL_ID;
    } catch {
      return DEFAULT_WHISPER_MODEL_ID;
    }
  });
  const [defaultSilenceConfig, setDefaultSilenceConfig] = useState<SilenceConfig>(DEFAULT_SILENCE_CONFIG);

  // Active editor workspace state + undo/redo history
  const [history, setHistory] = useState<HistoryStack<ProjectWorkspaceData> | null>(null);
  const workspace = history?.present || null;
  const [sourceBlob, setSourceBlob] = useState<Blob | null>(null);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');

  // Modals & status
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadWarning, setUploadWarning] = useState<string | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [aiStatusMessage, setAiStatusMessage] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const autosaveTimer = useRef<number | null>(null);

  const refreshStorageAndProjects = useCallback(async () => {
    const [list, est] = await Promise.all([
      storageAdapter.listProjects().catch(() => [] as Project[]),
      storageAdapter.getStorageEstimate(),
    ]);
    setProjects(list);
    setStorageInfo(est);
  }, []);

  const refreshCapabilitiesAndModels = useCallback(async () => {
    const [caps, cachedMap, est] = await Promise.all([
      detectBrowserCapabilities(),
      inspectCachedModels(),
      storageAdapter.getStorageEstimate(),
    ]);
    setCapabilities(caps);
    setCachedModelCount(Object.values(cachedMap).filter((m) => m.cached).length);
    setStorageInfo(est);
  }, []);

  const handleSelectModel = useCallback((modelId: string) => {
    setSelectedModelId(modelId);
    try {
      window.localStorage.setItem(MODEL_PREF_KEY, modelId);
    } catch {
      // Ignore localStorage quota/privacy errors
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await Promise.all([refreshStorageAndProjects(), refreshCapabilitiesAndModels()]);
      if (mounted) setLoadingBoot(false);
    })();
    return () => {
      mounted = false;
    };
  }, [refreshStorageAndProjects, refreshCapabilitiesAndModels]);

  // Debounced autosave whenever workspace changes
  const scheduleSave = useCallback(
    (nextWorkspace: ProjectWorkspaceData) => {
      setSaveStatus('saving');
      if (autosaveTimer.current) {
        window.clearTimeout(autosaveTimer.current);
      }
      autosaveTimer.current = window.setTimeout(async () => {
        try {
          await storageAdapter.saveWorkspace(nextWorkspace);
          setSaveStatus('saved');
          const list = await storageAdapter.listProjects();
          setProjects(list);
        } catch {
          setSaveStatus('error');
        }
      }, 450);
    },
    []
  );

  const commitWorkspace = useCallback(
    (updater: (prev: ProjectWorkspaceData) => ProjectWorkspaceData, recordHistory = true) => {
      setHistory((prevStack) => {
        if (!prevStack) return prevStack;
        const next = updater(prevStack.present);
        scheduleSave(next);
        return recordHistory
          ? pushHistory(prevStack, next)
          : { ...prevStack, present: next };
      });
    },
    [scheduleSave]
  );

  const loadProjectMediaBlob = useCallback(async (ws: ProjectWorkspaceData) => {
    const activeId = ws.project.activeMediaId || ws.mediaAssets[0]?.id;
    if (!activeId) {
      setSourceBlob(null);
      return;
    }
    const blob = await storageAdapter.getMediaBlob(activeId).catch(() => null);
    setSourceBlob(blob);
  }, []);

  const handleOpenProject = useCallback(
    async (projectId: string, targetNav: NavView = 'editor') => {
      const ws = await storageAdapter.loadWorkspace(projectId);
      if (!ws) return;
      setHistory(createHistory(ws));
      setUploadError(null);
      setUploadWarning(null);
      setAiError(null);
      setSaveStatus('saved');
      await loadProjectMediaBlob(ws);
      setNav(targetNav);
    },
    [loadProjectMediaBlob]
  );

  const handleCreateOrUpdateProject = async (data: {
    name: string;
    subject: SubjectOption;
    gradeLevel: string;
    teacherName: string;
    preferredLanguage: LanguageCode;
    description: string;
  }) => {
    if (editingProject) {
      const existingWs = await storageAdapter.loadWorkspace(editingProject.id);
      if (existingWs) {
        const updatedWs: ProjectWorkspaceData = {
          ...existingWs,
          project: { ...existingWs.project, ...data, updatedAt: Date.now() },
        };
        await storageAdapter.saveWorkspace(updatedWs);
        if (workspace?.project.id === editingProject.id) {
          setHistory(createHistory(updatedWs));
        }
        await refreshStorageAndProjects();
      }
      setEditingProject(null);
      setProjectModalOpen(false);
      return;
    }

    const now = Date.now();
    const project: Project = {
      id: createId('proj'),
      name: data.name,
      subject: data.subject,
      gradeLevel: data.gradeLevel,
      teacherName: data.teacherName,
      preferredLanguage: data.preferredLanguage,
      description: data.description,
      aspectRatio: 'original',
      createdAt: now,
      updatedAt: now,
    };
    const ws = createEmptyWorkspace(project);
    ws.silenceConfig = { ...defaultSilenceConfig };
    await storageAdapter.saveWorkspace(ws);
    await refreshStorageAndProjects();
    setHistory(createHistory(ws));
    setSourceBlob(null);
    setProjectModalOpen(false);
    setNav('editor');
  };

  const handleDeleteProject = async (projectId: string) => {
    await storageAdapter.deleteProject(projectId);
    if (workspace?.project.id === projectId) {
      setHistory(null);
      setSourceBlob(null);
      setNav('projects');
    }
    await refreshStorageAndProjects();
  };

  const handleClearAllData = async () => {
    await storageAdapter.clearAllData();
    setHistory(null);
    setSourceBlob(null);
    await refreshStorageAndProjects();
    setNav('dashboard');
  };

  // --- Video Upload & Local Media Analysis ---
  const handleUploadFile = async (file: File) => {
    if (!workspace) return;
    setUploadError(null);
    setUploadWarning(null);

    const validation = validateVideoFile(file);
    if (!validation.valid) {
      setUploadError(validation.error || 'Unsupported video file.');
      return;
    }
    if (validation.warning) {
      setUploadWarning(validation.warning);
    }

    setUploadProgress(5);
    try {
      const meta = await extractVideoMetadata(file, (pct) => {
        setUploadProgress(Math.round(5 + pct * 0.75));
      });

      const assetId = createId('media');
      await storageAdapter.saveMediaBlob(assetId, file);
      setUploadProgress(88);

      // Extract waveform peaks locally (never auto-deletes pauses)
      const audioScan = await runSilenceDetectionOnBlob(file, workspace.silenceConfig);
      setUploadProgress(96);

      const asset: MediaAsset = {
        id: assetId,
        projectId: workspace.project.id,
        originalFilename: sanitizeFilename(file.name, 'recording.mp4'),
        mimeType: file.type || 'video/mp4',
        sizeBytes: file.size,
        durationSec: meta.durationSec,
        width: meta.width,
        height: meta.height,
        resolutionLabel: meta.resolutionLabel,
        hasAudio: audioScan.hasAudio,
        thumbnailDataUrl: meta.thumbnailDataUrl,
        filmstripDataUrls: meta.filmstripDataUrls,
        waveformPeaks: audioScan.waveformPeaks,
        createdAt: Date.now(),
      };

      setSourceBlob(file);
      commitWorkspace((prev) => ({
        ...prev,
        project: {
          ...prev.project,
          activeMediaId: assetId,
          thumbnailDataUrl: prev.project.thumbnailDataUrl || meta.thumbnailDataUrl,
        },
        mediaAssets: [asset, ...prev.mediaAssets],
      }));
      await refreshStorageAndProjects();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to import video.');
    } finally {
      setUploadProgress(null);
    }
  };

  const handleCreateTestRecording = async () => {
    setUploadError(null);
    setUploadProgress(15);
    try {
      const { createSyntheticTestRecording } = await import('./services/sampleGenerator');
      const testFile = await createSyntheticTestRecording();
      await handleUploadFile(testFile);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not generate test recording.');
      setUploadProgress(null);
    }
  };

  const handleSelectMedia = async (assetId: string) => {
    if (!workspace) return;
    const blob = await storageAdapter.getMediaBlob(assetId);
    if (!blob) {
      setUploadError('Media blob could not be found in local storage.');
      return;
    }
    setSourceBlob(blob);
    commitWorkspace((prev) => ({
      ...prev,
      project: { ...prev.project, activeMediaId: assetId },
    }));
  };

  const handleRemoveMedia = async (assetId: string) => {
    if (!workspace) return;
    await storageAdapter.deleteMediaBlob(assetId);
    const remaining = workspace.mediaAssets.filter((m) => m.id !== assetId);
    const nextActive = remaining[0]?.id;
    commitWorkspace((prev) => ({
      ...prev,
      project: { ...prev.project, activeMediaId: nextActive },
      mediaAssets: remaining,
    }));
    if (nextActive) {
      const blob = await storageAdapter.getMediaBlob(nextActive);
      setSourceBlob(blob);
    } else {
      setSourceBlob(null);
    }
    await refreshStorageAndProjects();
  };

  // --- Silence Detection (Local Web Audio) ---
  const handleRunSilenceDetection = async () => {
    if (!workspace || !sourceBlob) return;
    setBusyAction('silence');
    setAiError(null);
    setAiStatusMessage('Scanning audio track locally for pauses...');
    try {
      const res = await runSilenceDetectionOnBlob(sourceBlob, workspace.silenceConfig);
      commitWorkspace((prev) => ({
        ...prev,
        pauses: res.pauses,
        mediaAssets: prev.mediaAssets.map((m) =>
          m.id === prev.project.activeMediaId
            ? { ...m, waveformPeaks: res.waveformPeaks, hasAudio: res.hasAudio }
            : m
        ),
      }));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Silence detection failed.');
    } finally {
      setBusyAction(null);
      setAiStatusMessage(null);
    }
  };

  const handleUpdatePauseStatus = (id: string, status: SilenceRegion['status']) => {
    commitWorkspace((prev) => {
      const pause = prev.pauses.find((p) => p.id === id);
      if (!pause) return prev;
      const nextPauses = prev.pauses.map((p) => (p.id === id ? { ...p, status } : p));
      let nextDecisions = [...prev.editDecisions];
      const existingIdx = nextDecisions.findIndex(
        (d) => d.category === 'long-pause' && Math.abs(d.sourceIn - pause.start) < 0.05 && Math.abs(d.sourceOut - pause.end) < 0.05
      );
      if (status === 'approved') {
        if (existingIdx >= 0) {
          nextDecisions[existingIdx] = { ...nextDecisions[existingIdx], approvalState: 'approved' };
        } else {
          nextDecisions.push({
            id: createId('ed'),
            projectId: prev.project.id,
            sourceIn: pause.start,
            sourceOut: pause.end,
            action: 'remove',
            approvalState: 'approved',
            category: 'long-pause',
            reason: `Long pause (${pause.duration.toFixed(1)}s, ${pause.avgDb} dB)`,
            createdAt: Date.now(),
          });
        }
      } else if (existingIdx >= 0) {
        nextDecisions[existingIdx] = {
          ...nextDecisions[existingIdx],
          approvalState: status === 'rejected' ? 'rejected' : 'suggested',
        };
      }
      return { ...prev, pauses: nextPauses, editDecisions: nextDecisions };
    });
  };

  const handleUpdatePauseBounds = (id: string, start: number, end: number) => {
    commitWorkspace((prev) => ({
      ...prev,
      pauses: prev.pauses.map((p) => {
        if (p.id !== id) return p;
        const safeStart = Math.max(0, start);
        const safeEnd = Math.max(safeStart + 0.1, end);
        return {
          ...p,
          start: Number(safeStart.toFixed(2)),
          end: Number(safeEnd.toFixed(2)),
          duration: Number((safeEnd - safeStart).toFixed(2)),
        };
      }),
    }));
  };

  // --- 100% Local On-Device Transcription & Content Analysis ---
  const handleRunTranscription = async (lang: LanguageCode, _mode: 'structured' | 'verbatim') => {
    if (!workspace || !sourceBlob) return;
    setBusyAction('transcribe');
    setAiError(null);
    setAiStatusMessage('Decoding local audio track...');
    try {
      const [{ decoded }, { localWhisperRunner }] = await Promise.all([
        Promise.resolve({ decoded: await decodeAudioFromBlob(sourceBlob) }),
        import('./services/localAiClient'),
      ]);
      if (!decoded || decoded.durationSec <= 0) {
        throw new Error('Could not extract an audio track from this video recording.');
      }
      const res = await localWhisperRunner.transcribeLocal({
        projectId: workspace.project.id,
        modelId: selectedModelId,
        preferWebGpu: Boolean(capabilities?.webGpu),
        monoSamples: decoded.monoSamples,
        sampleRate: decoded.sampleRate,
        language: lang,
        onProgress: (p) => {
          if (p.file && p.progress !== undefined) {
            setAiStatusMessage(`Loading ${p.file} (${Math.round(p.progress)}%)...`);
          } else {
            setAiStatusMessage(p.status);
          }
        },
      });
      res.segments.sort((a, b) => a.start - b.start);
      commitWorkspace((prev) => ({ ...prev, transcript: res.segments }));
      await refreshCapabilitiesAndModels();
      if (res.segments.length === 0) {
        setAiError('Whisper completed but detected no spoken words in this recording.');
      }
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Local Whisper transcription failed. Download a Whisper model in Settings first and retry.'
      );
    } finally {
      setBusyAction(null);
      setAiStatusMessage(null);
    }
  };

  const handleRunAiAnalysis = async () => {
    if (!workspace || workspace.transcript.length === 0) return;
    setBusyAction('analysis');
    setAiError(null);
    try {
      const { analyzeTranscriptLocally } = await import('./services/localAnalyzer');
      const analysis = analyzeTranscriptLocally(workspace.transcript, workspace.project.subject);
      commitWorkspace((prev) => ({ ...prev, analysis }));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Local lesson analysis failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunAiSuggestions = async () => {
    if (!workspace || workspace.transcript.length === 0) return;
    const duration =
      workspace.mediaAssets.find((m) => m.id === workspace.project.activeMediaId)?.durationSec ||
      workspace.transcript[workspace.transcript.length - 1].end;
    setBusyAction('suggestions');
    setAiError(null);
    try {
      const { generateLocalEditSuggestions } = await import('./services/localAnalyzer');
      const suggestions = generateLocalEditSuggestions(
        workspace.project.id,
        workspace.transcript,
        workspace.pauses,
        Math.max(1, duration)
      );
      commitWorkspace((prev) => ({
        ...prev,
        editDecisions: [...prev.editDecisions, ...suggestions],
      }));
      if (suggestions.length === 0) {
        setAiError('No additional local cut suggestions found for this transcript.');
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Could not generate local edit suggestions.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunChapters = async () => {
    if (!workspace || workspace.transcript.length === 0) return;
    setBusyAction('chapters');
    setAiError(null);
    try {
      const { generateLocalChapters } = await import('./services/localAnalyzer');
      const chapters: ChapterItem[] = generateLocalChapters(
        workspace.project.id,
        workspace.transcript,
        workspace.project.subject,
        workspace.project.name
      );
      commitWorkspace((prev) => ({ ...prev, chapters }));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Local chapter generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunTitles = async () => {
    if (!workspace || workspace.transcript.length === 0) return;
    setBusyAction('titles');
    setAiError(null);
    try {
      const { generateLocalContentPack } = await import('./services/localAnalyzer');
      const pack = generateLocalContentPack(
        workspace.transcript,
        workspace.project.subject,
        workspace.project.gradeLevel,
        workspace.project.name,
        workspace.project.teacherName
      );
      commitWorkspace((prev) => ({
        ...prev,
        aiContent: {
          ...(prev.aiContent || { updatedAt: Date.now() }),
          titles: pack.titles,
          thumbnailIdeas: pack.thumbnailIdeas,
          updatedAt: Date.now(),
        },
      }));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Title suggestion failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunDescription = async () => {
    if (!workspace || workspace.transcript.length === 0) return;
    setBusyAction('description');
    setAiError(null);
    try {
      const { generateLocalContentPack } = await import('./services/localAnalyzer');
      const pack = generateLocalContentPack(
        workspace.transcript,
        workspace.project.subject,
        workspace.project.gradeLevel,
        workspace.project.name,
        workspace.project.teacherName
      );
      commitWorkspace((prev) => ({
        ...prev,
        aiContent: {
          ...(prev.aiContent || { updatedAt: Date.now() }),
          description: pack.description,
          summary: pack.summary,
          keyTakeaways: pack.keyTakeaways,
          updatedAt: Date.now(),
        },
      }));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Description generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunRevision = async () => {
    if (!workspace || workspace.transcript.length === 0) return;
    setBusyAction('revision');
    setAiError(null);
    try {
      const { generateLocalContentPack } = await import('./services/localAnalyzer');
      const pack = generateLocalContentPack(
        workspace.transcript,
        workspace.project.subject,
        workspace.project.gradeLevel,
        workspace.project.name,
        workspace.project.teacherName
      );
      commitWorkspace((prev) => ({
        ...prev,
        aiContent: {
          ...(prev.aiContent || { updatedAt: Date.now() }),
          revisionQuestions: pack.revisionQuestions,
          glossary: pack.glossary,
          updatedAt: Date.now(),
        },
      }));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Revision question generation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  // --- Computed Export Data ---
  const activeMedia = useMemo(() => {
    if (!workspace) return null;
    return (
      workspace.mediaAssets.find((m) => m.id === workspace.project.activeMediaId) ||
      workspace.mediaAssets[0] ||
      null
    );
  }, [workspace]);

  const keptRanges = useMemo(
    () => (workspace && activeMedia ? computeKeptRanges(activeMedia.durationSec, workspace.editDecisions) : []),
    [workspace, activeMedia]
  );

  const downloadTextFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (loadingBoot) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#0E1013] text-sm text-[#9BA4B2]">
        Loading LessonForge AI Studio...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-[#0E1013] text-[#E8ECF2] overflow-hidden">
      {/* Studio Top Bar (hidden when inside fullscreen Video Editor workspace) */}
      {nav !== 'editor' && (
        <header className="flex items-center justify-between gap-8 border-b border-[#262B34] bg-[#14171C] px-6 py-3.5 shrink-0">
          <button
            type="button"
            onClick={() => setNav('dashboard')}
            className="text-base font-bold tracking-tight text-[#E8ECF2] whitespace-nowrap shrink-0"
          >
            LessonForge AI
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {NAV_ITEMS.map((item) => {
              const active = nav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'editor' && !workspace && projects.length > 0) {
                      handleOpenProject(projects[0].id, 'editor');
                    } else {
                      setNav(item.id);
                    }
                  }}
                  className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                    active
                      ? 'text-[#E8ECF2] border-b-2 border-[#E09F3E]'
                      : 'text-[#9BA4B2] hover:text-[#E8ECF2]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => {
                setEditingProject(null);
                setProjectModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded bg-[#E09F3E] px-3.5 py-2 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              New Project
            </button>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main className="flex-1 min-h-0 overflow-y-auto">
        {nav === 'dashboard' && (
          <DashboardView
            projects={projects}
            storageInfo={storageInfo}
            capabilities={capabilities}
            cachedModelCount={cachedModelCount}
            onNewProject={() => {
              setEditingProject(null);
              setProjectModalOpen(true);
            }}
            onOpenProject={(id) => handleOpenProject(id, 'editor')}
            onNavigateProjects={() => setNav('projects')}
            onNavigateModels={() => setNav('settings')}
          />
        )}

        {nav === 'projects' && (
          <Suspense fallback={<RouteLoadingFallback label="projects" />}>
            <ProjectsView
              projects={projects}
              onNewProject={() => {
                setEditingProject(null);
                setProjectModalOpen(true);
              }}
              onOpenProject={(id) => handleOpenProject(id, 'editor')}
              onEditProject={(proj) => {
                setEditingProject(proj);
                setProjectModalOpen(true);
              }}
              onDeleteProject={handleDeleteProject}
            />
          </Suspense>
        )}

        {nav === 'settings' && (
          <Suspense fallback={<RouteLoadingFallback label="settings & model manager" />}>
            <SettingsView
              storageInfo={storageInfo}
              capabilities={capabilities}
              selectedModelId={selectedModelId}
              onSelectModel={handleSelectModel}
              onCapabilitiesRefresh={refreshCapabilitiesAndModels}
              silenceConfig={workspace?.silenceConfig || defaultSilenceConfig}
              onUpdateSilenceConfig={(cfg) => {
                setDefaultSilenceConfig(cfg);
                if (workspace) {
                  commitWorkspace((prev) => ({ ...prev, silenceConfig: cfg }), false);
                }
              }}
              onClearAllData={handleClearAllData}
            />
          </Suspense>
        )}

        {nav === 'ai-tools' && (
          <Suspense fallback={<RouteLoadingFallback label="local content tools" />}>
            <AiToolsView
              workspace={workspace}
              busyAction={busyAction}
              aiError={aiError}
              onRunAnalysis={handleRunAiAnalysis}
              onRunChapters={handleRunChapters}
              onRunTitles={handleRunTitles}
              onRunDescription={handleRunDescription}
              onRunRevision={handleRunRevision}
              onUpdateChapters={(chapters) => commitWorkspace((prev) => ({ ...prev, chapters }))}
              onUpdateAiContent={(patch) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  aiContent: {
                    ...(prev.aiContent || { updatedAt: Date.now() }),
                    ...patch,
                    updatedAt: Date.now(),
                  },
                }))
              }
              onJumpToEditor={() => setNav('editor')}
            />
          </Suspense>
        )}

        {nav === 'editor' && (
          workspace ? (
            <Suspense fallback={<RouteLoadingFallback label="video editor" />}>
              <VideoEditor
              workspace={workspace}
              sourceBlob={sourceBlob}
              saveStatus={saveStatus}
              canUndo={Boolean(history && history.past.length > 0)}
              canRedo={Boolean(history && history.future.length > 0)}
              uploadProgress={uploadProgress}
              uploadError={uploadError}
              uploadWarning={uploadWarning}
              busyAction={busyAction}
              aiStatusMessage={aiStatusMessage}
              aiError={aiError}
              onBackDashboard={() => setNav('dashboard')}
              onUndo={() =>
                setHistory((h) => {
                  if (!h) return h;
                  const next = undoHistory(h);
                  scheduleSave(next.present);
                  return next;
                })
              }
              onRedo={() =>
                setHistory((h) => {
                  if (!h) return h;
                  const next = redoHistory(h);
                  scheduleSave(next.present);
                  return next;
                })
              }
              onOpenExport={() => setExportModalOpen(true)}
              onUploadFile={handleUploadFile}
              onCreateTestRecording={handleCreateTestRecording}
              onSelectMedia={handleSelectMedia}
              onRemoveMedia={handleRemoveMedia}
              onUpdateSilenceConfig={(cfg) =>
                commitWorkspace((prev) => ({ ...prev, silenceConfig: cfg }), false)
              }
              onRunSilenceDetection={handleRunSilenceDetection}
              onRunTranscription={handleRunTranscription}
              onRunAiSuggestions={handleRunAiSuggestions}
              onRunAiAnalysis={handleRunAiAnalysis}
              onUpdateAspectRatio={(ar) =>
                commitWorkspace((prev) => ({ ...prev, project: { ...prev.project, aspectRatio: ar } }))
              }
              onAddManualCut={(sourceIn, sourceOut, reason) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  editDecisions: [
                    ...prev.editDecisions,
                    {
                      id: createId('ed'),
                      projectId: prev.project.id,
                      sourceIn,
                      sourceOut,
                      action: 'remove',
                      approvalState: 'approved',
                      category: 'manual-cut',
                      reason,
                      createdAt: Date.now(),
                    },
                  ],
                }))
              }
              onUpdateEditDecision={(id, patch) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  editDecisions: prev.editDecisions.map((ed) => (ed.id === id ? { ...ed, ...patch } : ed)),
                }))
              }
              onDeleteEditDecision={(id) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  editDecisions: prev.editDecisions.filter((ed) => ed.id !== id),
                }))
              }
              onUpdatePauseStatus={handleUpdatePauseStatus}
              onUpdatePauseBounds={handleUpdatePauseBounds}
              onUpdateTranscriptSegment={(id, patch) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  transcript: prev.transcript.map((s) => (s.id === id ? { ...s, ...patch } : s)),
                }))
              }
              onAddTranscriptSegment={(text, timeSec) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  transcript: [
                    ...prev.transcript,
                    {
                      id: createId('seg'),
                      projectId: prev.project.id,
                      start: Number(timeSec.toFixed(2)),
                      end: Number(Math.min(activeMedia?.durationSec || timeSec + 3, timeSec + 3).toFixed(2)),
                      text,
                      language: prev.project.preferredLanguage,
                    },
                  ].sort((a, b) => a.start - b.start),
                }))
              }
              onSplitTranscriptSegment={(id) =>
                commitWorkspace((prev) => {
                  const idx = prev.transcript.findIndex((s) => s.id === id);
                  if (idx < 0) return prev;
                  const seg = prev.transcript[idx];
                  const content = (seg.editedText ?? seg.text).trim();
                  const words = content.split(/\s+/);
                  if (words.length < 2) return prev;
                  const midWord = Math.ceil(words.length / 2);
                  const midTime = Number(((seg.start + seg.end) / 2).toFixed(2));
                  const first: TranscriptSegment = {
                    ...seg,
                    end: midTime,
                    text: words.slice(0, midWord).join(' '),
                    editedText: undefined,
                  };
                  const second: TranscriptSegment = {
                    ...seg,
                    id: createId('seg'),
                    start: midTime,
                    text: words.slice(midWord).join(' '),
                    editedText: undefined,
                  };
                  const next = [...prev.transcript];
                  next.splice(idx, 1, first, second);
                  return { ...prev, transcript: next };
                })
              }
              onMergeTranscriptWithNext={(id) =>
                commitWorkspace((prev) => {
                  const idx = prev.transcript.findIndex((s) => s.id === id);
                  if (idx < 0 || idx >= prev.transcript.length - 1) return prev;
                  const a = prev.transcript[idx];
                  const b = prev.transcript[idx + 1];
                  const merged: TranscriptSegment = {
                    ...a,
                    end: b.end,
                    text: `${(a.editedText ?? a.text).trim()} ${(b.editedText ?? b.text).trim()}`,
                    editedText: undefined,
                  };
                  const next = [...prev.transcript];
                  next.splice(idx, 2, merged);
                  return { ...prev, transcript: next };
                })
              }
              onProposeCutFromSegment={(seg) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  editDecisions: [
                    ...prev.editDecisions,
                    {
                      id: createId('ed'),
                      projectId: prev.project.id,
                      sourceIn: seg.start,
                      sourceOut: seg.end,
                      action: 'remove',
                      approvalState: 'suggested',
                      category: 'transcript-cut',
                      reason: `Proposed cut: "${(seg.editedText ?? seg.text).slice(0, 60)}"`,
                      uncertaintyNote: 'Review before approving cut.',
                      createdAt: Date.now(),
                    },
                  ],
                }))
              }
              onGenerateSubtitles={() =>
                commitWorkspace((prev) => ({
                  ...prev,
                  subtitles: generateSubtitlesFromTranscript(prev.project.id, prev.transcript),
                }))
              }
              onApplySubtitleTemplate={(tpl: SubtitleTemplateId) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  subtitleStyle: { ...prev.subtitleStyle, ...SUBTITLE_TEMPLATES[tpl].style },
                }))
              }
              onAddSubtitleCue={(timeSec) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  subtitles: [
                    ...prev.subtitles,
                    {
                      id: createId('sub'),
                      projectId: prev.project.id,
                      start: Number(timeSec.toFixed(2)),
                      end: Number(Math.min(activeMedia?.durationSec || timeSec + 3, timeSec + 3).toFixed(2)),
                      text: 'Enter caption text',
                    },
                  ].sort((a, b) => a.start - b.start),
                }))
              }
              onUpdateSubtitleCue={(id, patch: Partial<SubtitleCue>) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  subtitles: prev.subtitles.map((c) => (c.id === id ? { ...c, ...patch } : c)),
                }))
              }
              onDeleteSubtitleCue={(id) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  subtitles: prev.subtitles.filter((c) => c.id !== id),
                }))
              }
              onUpdateSubtitleStyle={(patch: Partial<SubtitleStyle>) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  subtitleStyle: { ...prev.subtitleStyle, ...patch },
                }))
              }
              onExportSrt={() => {
                const base = sanitizeFilename(workspace.project.name, 'captions');
                downloadTextFile(
                  exportSubtitlesToSrt(workspace.subtitles, keptRanges),
                  `${base}.srt`,
                  'text/plain;charset=utf-8'
                );
              }}
              onExportVtt={() => {
                const base = sanitizeFilename(workspace.project.name, 'captions');
                downloadTextFile(
                  exportSubtitlesToVtt(workspace.subtitles, keptRanges),
                  `${base}.vtt`,
                  'text/vtt;charset=utf-8'
                );
              }}
              onAddOverlay={(kind: OverlayKind, text: string, timeSec: number, subtext?: string) => {
                const dur = activeMedia?.durationSec || 10;
                const end = kind === 'watermark' ? dur : Math.min(dur, timeSec + 4);
                const position: OverlayItem['position'] =
                  kind === 'watermark'
                    ? 'bottom-right'
                    : kind === 'title-card' || kind === 'intro-screen' || kind === 'outro-screen'
                    ? 'center'
                    : kind === 'teacher-name'
                    ? 'bottom-left'
                    : 'top-left';
                commitWorkspace((prev) => ({
                  ...prev,
                  overlays: [
                    ...prev.overlays,
                    {
                      id: createId('ov'),
                      projectId: prev.project.id,
                      kind,
                      text,
                      subtext,
                      start: Number((kind === 'watermark' ? 0 : timeSec).toFixed(2)),
                      end: Number(end.toFixed(2)),
                      position,
                      fontSize: kind === 'title-card' || kind === 'intro-screen' ? 36 : 24,
                      textColor: '#F5F7FA',
                      bgColor: kind === 'formula' ? '#1E2D24' : '#14171C',
                      bgOpacity: kind === 'watermark' ? 0.55 : 0.88,
                      animation: 'fade',
                    },
                  ],
                }));
              }}
              onUpdateOverlay={(id, patch: Partial<OverlayItem>) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  overlays: prev.overlays.map((o) => (o.id === id ? { ...o, ...patch } : o)),
                }))
              }
              onDeleteOverlay={(id) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  overlays: prev.overlays.filter((o) => o.id !== id),
                }))
              }
              onAddMarker={(timeSec) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  markers: [
                    ...prev.markers,
                    {
                      id: createId('mk'),
                      timeSec: Number(timeSec.toFixed(2)),
                      label: `Marker ${prev.markers.length + 1}`,
                    },
                  ],
                }))
              }
              onUpdateBranding={(patch) =>
                commitWorkspace((prev) => ({
                  ...prev,
                  project: { ...prev.project, ...patch },
                }))
              }
            />
            </Suspense>
          ) : (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <Video className="h-8 w-8 text-[#6F7887] mb-3" />
              <h1 className="text-base font-semibold text-[#E8ECF2]">No active lesson open</h1>
              <p className="mt-1 text-xs text-[#9BA4B2]">
                Create a new lesson project or pick an existing one to open the editor workspace.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingProject(null);
                  setProjectModalOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded bg-[#E09F3E] px-4 py-2 text-xs font-semibold text-[#111317] hover:bg-[#ECB054]"
              >
                <Plus className="h-3.5 w-3.5" /> New Lesson Project
              </button>
            </div>
          )
        )}
      </main>

      {/* Modals (lazy-loaded only when opened) */}
      {projectModalOpen && (
        <Suspense fallback={null}>
          <ProjectModal
            open={projectModalOpen}
            initialProject={editingProject}
            onClose={() => {
              setProjectModalOpen(false);
              setEditingProject(null);
            }}
            onSubmit={handleCreateOrUpdateProject}
          />
        </Suspense>
      )}

      <OfflineIndicator />

      {workspace && exportModalOpen && (
        <Suspense fallback={null}>
          <ExportModal
            open={exportModalOpen}
            projectId={workspace.project.id}
            projectName={workspace.project.name}
            media={activeMedia}
            sourceBlob={sourceBlob}
            keptRanges={keptRanges}
            subtitles={workspace.subtitles}
            defaultAspectRatio={workspace.project.aspectRatio}
            onClose={() => setExportModalOpen(false)}
            onExportCompleted={(record: ExportRecord) => {
              commitWorkspace((prev) => ({
                ...prev,
                exports: [record, ...prev.exports],
              }), false);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
