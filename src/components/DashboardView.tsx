import React from 'react';
import { ArrowRight, Cpu, Film, HardDrive, Plus, Scissors, Sparkles, Upload } from 'lucide-react';
import type { Project, StorageEstimateInfo } from '../types/studio';
import type { BrowserCapabilities } from '../services/capabilities';
import { formatBytes, formatRelativeDate } from '../utils/time';
import { PWAInstallButton } from './PWAInstallButton';

const HERO_IMG = '/src/assets/images/studio_hero_desk_1798223765568.jpg';
const THUMB_FALLBACKS = [
  '/src/assets/images/lesson_thumb_physics_1798223766357.jpg',
  '/src/assets/images/lesson_thumb_cs_1798223767323.jpg',
];

interface DashboardViewProps {
  projects: Project[];
  storageInfo: StorageEstimateInfo;
  capabilities: BrowserCapabilities | null;
  cachedModelCount: number;
  onNewProject: () => void;
  onOpenProject: (projectId: string) => void;
  onNavigateProjects: () => void;
  onNavigateModels: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  projects,
  storageInfo,
  capabilities,
  cachedModelCount,
  onNewProject,
  onOpenProject,
  onNavigateProjects,
  onNavigateModels,
}) => {
  const recent = projects.slice(0, 6);
  const usedPct =
    storageInfo.supported && storageInfo.quotaBytes > 0
      ? Math.min(100, Math.max(1, (storageInfo.usageBytes / storageInfo.quotaBytes) * 100))
      : 0;

  return (
    <div className="mx-auto max-w-[1220px] px-6 py-7 space-y-8">
      {/* Hero Banner Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-0 overflow-hidden rounded-md border border-[#262B34] bg-[#14171C]">
        <div className="lg:col-span-6 flex flex-col justify-between p-7 lg:p-8">
          <div className="space-y-3">
            <p className="text-xs font-medium text-[#E09F3E]">
              Installable Browser-Only PWA · Zero Cloud Uploads
            </p>
            <h1 className="text-3xl font-semibold tracking-tight text-[#E8ECF2] leading-tight [text-wrap:balance]">
              Teach better. Create smarter. Publish professionally.
            </h1>
            <p className="text-sm text-[#9BA4B2] leading-relaxed max-w-[48ch]">
              Install directly from Chrome or Edge with no EXE, Python, or API keys. Edit videos, run local Whisper speech recognition, add educational overlays, and export MP4 lessons right on your device.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-6">
            <button
              type="button"
              onClick={onNewProject}
              className="inline-flex items-center gap-2 rounded bg-[#E09F3E] px-4 py-2.5 text-sm font-semibold text-[#111317] hover:bg-[#ECB054] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              New Lesson Project
            </button>
            <PWAInstallButton />
          </div>
        </div>

        <div className="lg:col-span-6 relative min-h-[220px] bg-[#0E1013]">
          <img
            src={HERO_IMG}
            alt="LessonForge AI dark editing studio desk with audio waveforms"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#14171C] via-[#14171C]/20 to-transparent pointer-events-none" />
        </div>
      </section>

      {/* Studio Metrics Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-px overflow-hidden rounded-md border border-[#262B34] bg-[#262B34]">
        <div className="bg-[#14171C] px-5 py-4">
          <div className="text-xs text-[#9BA4B2]">Saved Local Projects</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-medium text-[#E8ECF2] tabular-nums">
              {projects.length}
            </span>
            <span className="text-xs text-[#6F7887]">Stored in IndexedDB</span>
          </div>
        </div>

        <div className="bg-[#14171C] px-5 py-4">
          <div className="flex items-center justify-between text-xs text-[#9BA4B2]">
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5" />
              Browser Storage
            </span>
            <span className="text-[#6F7887]">
              {capabilities?.isPersisted
                ? 'Persistent'
                : capabilities?.opfs
                ? 'OPFS ready'
                : 'IndexedDB'}
            </span>
          </div>
          <div className="mt-1 font-mono text-lg font-medium text-[#E8ECF2] tabular-nums">
            {storageInfo.supported
              ? `${formatBytes(storageInfo.usageBytes)} / ${formatBytes(storageInfo.quotaBytes)}`
              : 'Estimate unavailable'}
          </div>
          {storageInfo.supported && storageInfo.quotaBytes > 0 && (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-sm bg-[#262B34]">
              <div className="h-full bg-[#E09F3E] transition-all" style={{ width: `${usedPct}%` }} />
            </div>
          )}
        </div>

        <div className="bg-[#14171C] px-5 py-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[#9BA4B2]">
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5" />
              Local AI Engine
            </span>
            <button
              type="button"
              onClick={onNavigateModels}
              className="text-[11px] text-[#E09F3E] hover:underline whitespace-nowrap"
            >
              Manage models
            </button>
          </div>
          <div className="mt-1 text-lg font-medium text-[#E8ECF2]">
            {capabilities ? `${capabilities.preferredBackend.toUpperCase()} · ${cachedModelCount} cached` : 'Checking...'}
          </div>
          <div className="mt-0.5 text-xs text-[#6F7887]">
            Zero external AI APIs or mandatory fees
          </div>
        </div>
      </section>

      {/* Recent Projects */}
      <section className="space-y-4">
        <div className="flex items-center justify-between border-b border-[#262B34] pb-3">
          <h2 className="text-base font-semibold text-[#E8ECF2]">Recent Projects</h2>
          {projects.length > 0 && (
            <button
              type="button"
              onClick={onNavigateProjects}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#9BA4B2] hover:text-[#E8ECF2] transition-colors whitespace-nowrap shrink-0"
            >
              Manage all ({projects.length})
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {recent.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[#2F3642] bg-[#14171C]/60 px-6 py-14 text-center">
            <Film className="h-8 w-8 text-[#6F7887] mb-3" />
            <h3 className="text-sm font-medium text-[#E8ECF2]">No lesson projects yet</h3>
            <p className="mt-1 text-xs text-[#9BA4B2] max-w-md">
              Create your first project to upload an MP4, MOV, WebM, or MKV recording—or synthesize a 10-second test recording right in the browser to explore pause detection, cutting, subtitles, and MP4 export.
            </p>
            <button
              type="button"
              onClick={onNewProject}
              className="mt-5 inline-flex items-center gap-2 rounded bg-[#E09F3E] px-4 py-2 text-xs font-semibold text-[#111317] hover:bg-[#ECB054] transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Create First Project
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {recent.map((proj, idx) => (
              <button
                key={proj.id}
                type="button"
                onClick={() => onOpenProject(proj.id)}
                className="group flex flex-col overflow-hidden rounded-md border border-[#262B34] bg-[#14171C] text-left hover:border-[#3D4656] transition-colors"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-[#0E1013]">
                  <img
                    src={proj.thumbnailDataUrl || THUMB_FALLBACKS[idx % THUMB_FALLBACKS.length]}
                    alt={`${proj.name} preview thumbnail`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-[1.02] transition-transform duration-200"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                </div>
                <div className="flex flex-col gap-1 p-4">
                  <h3 className="text-sm font-semibold text-[#E8ECF2] truncate group-hover:text-[#E09F3E] transition-colors">
                    {proj.name}
                  </h3>
                  <div className="flex items-center gap-2 text-xs text-[#9BA4B2] truncate">
                    <span>{proj.subject}</span>
                    <span aria-hidden="true">·</span>
                    <span>{proj.gradeLevel || 'All levels'}</span>
                  </div>
                  <div className="pt-1 flex items-center gap-2 text-xs text-[#6F7887] font-mono tabular-nums">
                    <span>Updated {formatRelativeDate(proj.updatedAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{proj.teacherName}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Quick Start Workflow */}
      <section className="space-y-4">
        <div className="border-b border-[#262B34] pb-3">
          <h2 className="text-base font-semibold text-[#E8ECF2]">Private Local Workflow</h2>
          <p className="text-xs text-[#9BA4B2] mt-0.5">
            AI suggests locally. You review and approve every single cut before exporting.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-2">
            <Upload className="h-4 w-4 text-[#E09F3E]" />
            <h3 className="text-sm font-semibold text-[#E8ECF2]">01. Install &amp; Cache Models Once</h3>
            <p className="text-xs text-[#9BA4B2] leading-relaxed">
              Install from Chrome or Edge as a standalone app. Download a Whisper ONNX speech model once into browser storage to transcribe completely offline.
            </p>
          </div>

          <div className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-2">
            <Sparkles className="h-4 w-4 text-[#E09F3E]" />
            <h3 className="text-sm font-semibold text-[#E8ECF2]">02. Edit &amp; Review Locally</h3>
            <p className="text-xs text-[#9BA4B2] leading-relaxed">
              Detect pauses via Web Audio, run Whisper inside a Web Worker (WebGPU or WASM fallback), and review proposed cuts for repetitions and restarts without auto-deletion.
            </p>
          </div>

          <div className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-2">
            <Scissors className="h-4 w-4 text-[#E09F3E]" />
            <h3 className="text-sm font-semibold text-[#E8ECF2]">03. Export Verified MP4</h3>
            <p className="text-xs text-[#9BA4B2] leading-relaxed">
              Add subtitles, formula callouts, and markers. Export H.264/AAC MP4 plus synchronized SRT/VTT captions via single-threaded FFmpeg WebAssembly.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
