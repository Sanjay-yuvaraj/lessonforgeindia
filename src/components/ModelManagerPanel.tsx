import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Download, HardDrive, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import type { BrowserCapabilities } from '../services/capabilities';
import { requestPersistentStorage } from '../services/capabilities';
import {
  deleteCachedModel,
  inspectCachedModels,
  LOCAL_WHISPER_MODELS,
  type CachedModelStatus,
} from '../services/modelCatalog';
import type { ModelLoadProgress } from '../services/localAiClient';
import { formatBytes } from '../utils/time';

interface ModelManagerPanelProps {
  capabilities: BrowserCapabilities | null;
  selectedModelId: string;
  onSelectModel: (modelId: string) => void;
  onCapabilitiesRefresh: () => void;
}

export const ModelManagerPanel: React.FC<ModelManagerPanelProps> = ({
  capabilities,
  selectedModelId,
  onSelectModel,
  onCapabilitiesRefresh,
}) => {
  const [statuses, setStatuses] = useState<Record<string, CachedModelStatus>>({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [progress, setProgress] = useState<ModelLoadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requestingPersist, setRequestingPersist] = useState(false);

  const refreshCacheStatus = useCallback(async () => {
    const map = await inspectCachedModels();
    setStatuses(map);
  }, []);

  useEffect(() => {
    refreshCacheStatus();
  }, [refreshCacheStatus]);

  const handleDownload = async (modelId: string) => {
    setDownloadingId(modelId);
    setError(null);
    setProgress({ status: 'Loading local Whisper runtime worker...' });
    try {
      const { localWhisperRunner } = await import('../services/localAiClient');
      await localWhisperRunner.downloadModel(
        modelId,
        Boolean(capabilities?.webGpu),
        (p) => setProgress(p)
      );
      onSelectModel(modelId);
      await refreshCacheStatus();
      onCapabilitiesRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Model download failed. Check your connection and try again.');
    } finally {
      setDownloadingId(null);
      setProgress(null);
    }
  };

  const handleCancelDownload = async () => {
    try {
      const { localWhisperRunner } = await import('../services/localAiClient');
      localWhisperRunner.terminate();
    } catch {
      // Worker may not have initialized yet
    }
    setDownloadingId(null);
    setProgress(null);
  };

  const handleDelete = async (modelId: string) => {
    await deleteCachedModel(modelId);
    await refreshCacheStatus();
    onCapabilitiesRefresh();
  };

  const handleRequestPersist = async () => {
    setRequestingPersist(true);
    try {
      await requestPersistentStorage();
      onCapabilitiesRefresh();
    } finally {
      setRequestingPersist(false);
    }
  };

  const progressPct =
    progress?.progress !== undefined && Number.isFinite(progress.progress)
      ? Math.min(100, Math.max(0, Math.round(progress.progress)))
      : null;

  return (
    <div className="space-y-5">
      {/* Device Capabilities */}
      <section className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#E09F3E]" />
            <h2 className="text-sm font-semibold text-[#E8ECF2]">On-Device Hardware &amp; Runtime</h2>
          </div>
          <span className="text-xs font-mono text-[#E09F3E]">
            Active backend: {capabilities?.preferredBackend?.toUpperCase() || 'Detecting...'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-[#262B34] pt-4 text-xs">
          <div>
            <div className="text-[#6F7887]">WebGPU Acceleration</div>
            <div className="mt-0.5 font-medium text-[#E8ECF2]">
              {capabilities?.webGpu ? 'Available' : 'Fallback to WASM'}
            </div>
            {capabilities?.webGpuAdapterName && (
              <div className="text-[10px] text-[#9BA4B2] truncate">{capabilities.webGpuAdapterName}</div>
            )}
          </div>
          <div>
            <div className="text-[#6F7887]">WebAssembly / Workers</div>
            <div className="mt-0.5 font-medium text-[#E8ECF2]">
              {capabilities?.webAssembly && capabilities?.webWorkers ? 'Supported' : 'Limited'}
            </div>
          </div>
          <div>
            <div className="text-[#6F7887]">OPFS Large Files</div>
            <div className="mt-0.5 font-medium text-[#E8ECF2]">
              {capabilities?.opfs ? 'Supported' : 'Using IndexedDB'}
            </div>
          </div>
          <div>
            <div className="text-[#6F7887]">Persistent Storage</div>
            <div className="mt-0.5 font-medium text-[#E8ECF2]">
              {capabilities?.isPersisted ? 'Granted' : 'Best-effort'}
            </div>
          </div>
        </div>

        {!capabilities?.isPersisted && capabilities?.persistentStorageSupported && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#262B34] pt-3.5 text-xs">
            <span className="text-[#9BA4B2] min-w-0">
              Request persistent storage so Chrome/Edge won&apos;t evict cached AI models or recordings under disk pressure.
            </span>
            <button
              type="button"
              disabled={requestingPersist}
              onClick={handleRequestPersist}
              className="rounded border border-[#2A313D] bg-[#1B1F26] px-3 py-1.5 text-xs font-medium text-[#E8ECF2] hover:border-[#E09F3E] whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              {requestingPersist ? 'Requesting...' : 'Request Persistent Storage'}
            </button>
          </div>
        )}
      </section>

      {/* Whisper ONNX Model Manager */}
      <section className="rounded-md border border-[#262B34] bg-[#14171C] p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-[#E09F3E]" />
              <h2 className="text-sm font-semibold text-[#E8ECF2]">Local Whisper Speech Models (ONNX)</h2>
            </div>
            <p className="text-xs text-[#9BA4B2] mt-1">
              Download a model once into browser-managed Cache Storage and reuse it privately without external AI APIs.
            </p>
          </div>
          <button
            type="button"
            onClick={refreshCacheStatus}
            className="rounded border border-[#2A313D] px-2.5 py-1 text-[11px] text-[#B8C0CC] hover:text-[#E8ECF2] whitespace-nowrap shrink-0"
          >
            Refresh Cache
          </button>
        </div>

        {error && (
          <div className="rounded border border-[#E05252]/40 bg-[#E05252]/10 p-3 text-xs text-[#F3A5A5]">
            {error}
          </div>
        )}

        {downloadingId && progress && (
          <div className="rounded border border-[#2A313D] bg-[#0E1013] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-2 text-[#E8ECF2]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E09F3E]" />
                {progress.file ? `Downloading ${progress.file}` : progress.status}
              </span>
              <button
                type="button"
                onClick={handleCancelDownload}
                className="text-[11px] text-[#F08A8A] hover:underline"
              >
                Cancel
              </button>
            </div>
            {progressPct !== null && (
              <div className="h-1.5 w-full overflow-hidden rounded bg-[#262B34]">
                <div
                  className="h-full bg-[#E09F3E] transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}
            <p className="text-[10px] font-mono tabular-nums text-[#6F7887]">
              {progress.loaded && progress.total
                ? `${formatBytes(progress.loaded)} / ${formatBytes(progress.total)}`
                : 'Storing weights directly in browser Cache API...'}
            </p>
          </div>
        )}

        <div className="divide-y divide-[#222730] border-t border-[#262B34]">
          {LOCAL_WHISPER_MODELS.map((model) => {
            const st = statuses[model.id];
            const isSelected = selectedModelId === model.id;
            const isBusy = downloadingId === model.id;
            return (
              <div key={model.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs font-semibold text-[#E8ECF2]">{model.label}</h3>
                    <span className="text-[11px] font-mono text-[#6F7887] tabular-nums">
                      ~{formatBytes(model.approxDownloadBytes)}
                    </span>
                    {st?.cached && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#2EB67D]">
                        <CheckCircle2 className="h-3 w-3" /> Cached locally
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#9BA4B2]">{model.shortDesc}</p>
                  <p className="text-[11px] text-[#6F7887]">
                    {model.languages} · {model.recommendedFor}
                    {st?.fileCount ? ` · ${st.fileCount} cached files` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectModel(model.id)}
                    className={`rounded border px-3 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                      isSelected
                        ? 'border-[#E09F3E] bg-[#E09F3E]/15 text-[#E8ECF2]'
                        : 'border-[#2A313D] text-[#9BA4B2] hover:text-[#E8ECF2]'
                    }`}
                  >
                    {isSelected ? 'Active' : 'Use Model'}
                  </button>

                  {!st?.cached ? (
                    <button
                      type="button"
                      disabled={Boolean(downloadingId)}
                      onClick={() => handleDownload(model.id)}
                      className="inline-flex items-center gap-1.5 rounded bg-[#E09F3E] px-3 py-1.5 text-[11px] font-semibold text-[#111317] hover:bg-[#ECB054] disabled:opacity-40 whitespace-nowrap"
                    >
                      <Download className="h-3 w-3" />
                      {isBusy ? 'Downloading...' : 'Download'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDelete(model.id)}
                      aria-label={`Delete cached ${model.label}`}
                      className="rounded border border-[#2A313D] p-1.5 text-[#9BA4B2] hover:border-[#E05252]/60 hover:text-[#E05252]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-start gap-2 rounded border border-[#262B34] bg-[#0E1013] p-3 text-[11px] text-[#9BA4B2]">
          <ShieldCheck className="h-4 w-4 text-[#2EB67D] shrink-0 mt-0.5" />
          <p>
            No external AI API keys or paid cloud endpoints are required. After a Whisper model finishes downloading into your browser cache, transcription runs inside a dedicated local Web Worker using WebGPU (when available) or WebAssembly/CPU fallback.
          </p>
        </div>
      </section>
    </div>
  );
};
