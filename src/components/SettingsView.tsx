import React, { useState } from 'react';
import { HardDrive, ShieldCheck, Trash2, SlidersHorizontal } from 'lucide-react';
import type { SilenceConfig, StorageEstimateInfo } from '../types/studio';
import type { BrowserCapabilities } from '../services/capabilities';
import { formatBytes } from '../utils/time';
import { MAX_VIDEO_FILE_BYTES, RECOMMENDED_MAX_DURATION_SEC } from '../utils/validation';
import { ModelManagerPanel } from './ModelManagerPanel';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  storageInfo: StorageEstimateInfo;
  capabilities: BrowserCapabilities | null;
  selectedModelId: string;
  onSelectModel: (modelId: string) => void;
  onCapabilitiesRefresh: () => void;
  silenceConfig: SilenceConfig;
  onUpdateSilenceConfig: (cfg: SilenceConfig) => void;
  onClearAllData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  storageInfo,
  capabilities,
  selectedModelId,
  onSelectModel,
  onCapabilitiesRefresh,
  silenceConfig,
  onUpdateSilenceConfig,
  onClearAllData,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const handleClear = async () => {
    setClearing(true);
    try {
      await onClearAllData();
      setConfirmClear(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="mx-auto max-w-[960px] px-6 py-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#262B34] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[#E8ECF2]">Settings, AI Models &amp; Offline Storage</h1>
          <p className="text-xs text-[#9BA4B2] mt-1">
            Manage browser-cached Whisper models, persistent storage, silence defaults, and standalone PWA installation.
          </p>
        </div>
        <PWAInstallButton compact />
      </div>

      {/* Local Model Manager & Hardware Detection */}
      <ModelManagerPanel
        capabilities={capabilities}
        selectedModelId={selectedModelId}
        onSelectModel={onSelectModel}
        onCapabilitiesRefresh={onCapabilitiesRefresh}
      />

      {/* Storage Quota Section */}
      <section className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-[#E09F3E]" />
          <h2 className="text-sm font-semibold text-[#E8ECF2]">Browser Storage Quota</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[#262B34] pt-4 text-xs">
          <div>
            <div className="text-[#9BA4B2]">Current Browser Usage</div>
            <div className="mt-1 font-mono text-base text-[#E8ECF2] tabular-nums">
              {storageInfo.supported ? formatBytes(storageInfo.usageBytes) : 'Unknown'}
            </div>
          </div>
          <div>
            <div className="text-[#9BA4B2]">Available Quota</div>
            <div className="mt-1 font-mono text-base text-[#E8ECF2] tabular-nums">
              {storageInfo.supported ? formatBytes(storageInfo.quotaBytes) : 'Unknown'}
            </div>
          </div>
          <div>
            <div className="text-[#9BA4B2]">MVP Media Limit</div>
            <div className="mt-1 font-mono text-base text-[#E8ECF2] tabular-nums">
              {Math.round(MAX_VIDEO_FILE_BYTES / (1024 * 1024))} MB / {RECOMMENDED_MAX_DURATION_SEC / 60} min
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#262B34] pt-4">
          <div className="text-xs text-[#9BA4B2]">
            Permanently delete all saved projects, transcripts, and uploaded video blobs from IndexedDB.
          </div>
          {confirmClear ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded border border-[#2A313D] px-3 py-1.5 text-xs text-[#9BA4B2] hover:text-[#E8ECF2]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={handleClear}
                className="rounded bg-[#E05252] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C94444]"
              >
                {clearing ? 'Deleting...' : 'Confirm Wipe'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 rounded border border-[#E05252]/50 px-3 py-1.5 text-xs font-medium text-[#F08A8A] hover:bg-[#E05252]/10 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete All Local Data
            </button>
          )}
        </div>
      </section>

      {/* Default Silence Detection */}
      <section className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#E09F3E]" />
          <h2 className="text-sm font-semibold text-[#E8ECF2]">Default Silence Detection Thresholds</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-[#262B34] pt-4">
          <label className="text-xs text-[#9BA4B2]">
            Min pause (sec)
            <input
              type="number"
              min={0.4}
              max={10}
              step={0.1}
              value={silenceConfig.minPauseSec}
              onChange={(e) =>
                onUpdateSilenceConfig({ ...silenceConfig, minPauseSec: Number(e.target.value) || 1.2 })
              }
              className="mt-1.5 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-1.5 font-mono text-xs text-[#E8ECF2] tabular-nums"
            />
          </label>
          <label className="text-xs text-[#9BA4B2]">
            Threshold (dB)
            <input
              type="number"
              min={-60}
              max={-10}
              step={1}
              value={silenceConfig.thresholdDb}
              onChange={(e) =>
                onUpdateSilenceConfig({ ...silenceConfig, thresholdDb: Number(e.target.value) || -34 })
              }
              className="mt-1.5 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-1.5 font-mono text-xs text-[#E8ECF2] tabular-nums"
            />
          </label>
          <label className="text-xs text-[#9BA4B2]">
            Pre-cut pad (sec)
            <input
              type="number"
              min={0}
              max={1}
              step={0.02}
              value={silenceConfig.prePadSec}
              onChange={(e) =>
                onUpdateSilenceConfig({ ...silenceConfig, prePadSec: Number(e.target.value) || 0 })
              }
              className="mt-1.5 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-1.5 font-mono text-xs text-[#E8ECF2] tabular-nums"
            />
          </label>
          <label className="text-xs text-[#9BA4B2]">
            Post-cut pad (sec)
            <input
              type="number"
              min={0}
              max={1}
              step={0.02}
              value={silenceConfig.postPadSec}
              onChange={(e) =>
                onUpdateSilenceConfig({ ...silenceConfig, postPadSec: Number(e.target.value) || 0 })
              }
              className="mt-1.5 w-full rounded border border-[#2A313D] bg-[#0E1013] px-2.5 py-1.5 font-mono text-xs text-[#E8ECF2] tabular-nums"
            />
          </label>
        </div>
      </section>

      {/* Privacy & Browser-Only Architecture */}
      <section className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#2EB67D]" />
          <h2 className="text-sm font-semibold text-[#E8ECF2]">100% Browser-Only Local Processing</h2>
        </div>
        <div className="border-t border-[#262B34] pt-3 space-y-2 text-xs leading-relaxed text-[#9BA4B2]">
          <p>
            LessonForge AI is designed as a standalone installable Progressive Web App. Original recordings, transcripts, subtitles, and exported MP4 videos never leave your computer.
          </p>
          <p>
            Zero external AI APIs, zero mandatory paid keys, and zero separate EXE/Python/FFmpeg installations are required. Once app assets, the FFmpeg WASM core, and your chosen Whisper ONNX model are cached in browser storage, local editing works completely offline.
          </p>
          <p className="text-[#6F7887]">
            Compatibility note: Desktop Google Chrome and Microsoft Edge on Windows provide the best PWA installation, WebGPU acceleration, OPFS, and WebAssembly performance. Long high-resolution exports remain bounded by browser RAM.
          </p>
        </div>
      </section>
    </div>
  );
};
