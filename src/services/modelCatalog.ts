export interface LocalModelSpec {
  id: string;
  label: string;
  shortDesc: string;
  approxDownloadBytes: number;
  languages: string;
  recommendedFor: string;
  minMemoryGb: number;
  supportsWebGpu: boolean;
}

export const LOCAL_WHISPER_MODELS: LocalModelSpec[] = [
  {
    id: 'Xenova/whisper-tiny',
    label: 'Whisper Tiny (Multilingual)',
    shortDesc: 'Fastest download and inference. Good for clear English lessons and quick previews on everyday laptops.',
    approxDownloadBytes: 75 * 1024 * 1024,
    languages: 'English, Tamil, Hindi & 90+ languages',
    recommendedFor: 'Quick local transcription on CPU/WASM or WebGPU',
    minMemoryGb: 4,
    supportsWebGpu: true,
  },
  {
    id: 'Xenova/whisper-base',
    label: 'Whisper Base (Multilingual)',
    shortDesc: 'Balanced accuracy and speed. Stronger recognition of classroom terminology and mixed accents.',
    approxDownloadBytes: 145 * 1024 * 1024,
    languages: 'English, Tamil, Hindi & 90+ languages',
    recommendedFor: 'Recommended default for most teachers',
    minMemoryGb: 6,
    supportsWebGpu: true,
  },
  {
    id: 'Xenova/whisper-small',
    label: 'Whisper Small (Multilingual)',
    shortDesc: 'Higher accuracy for Tamil, Hindi, and technical lectures. Best paired with WebGPU acceleration.',
    approxDownloadBytes: 250 * 1024 * 1024,
    languages: 'English, Tamil, Hindi & 90+ languages',
    recommendedFor: 'WebGPU-capable laptops with 8+ GB RAM',
    minMemoryGb: 8,
    supportsWebGpu: true,
  },
];

export const DEFAULT_WHISPER_MODEL_ID = 'Xenova/whisper-tiny';

export interface CachedModelStatus {
  modelId: string;
  cached: boolean;
  cachedBytes: number;
  fileCount: number;
}

/**
 * Inspect browser Cache API storage honestly to check which Whisper ONNX files
 * are actually downloaded and reusable offline.
 */
export async function inspectCachedModels(): Promise<Record<string, CachedModelStatus>> {
  const result: Record<string, CachedModelStatus> = {};
  for (const m of LOCAL_WHISPER_MODELS) {
    result[m.id] = { modelId: m.id, cached: false, cachedBytes: 0, fileCount: 0 };
  }
  if (typeof caches === 'undefined') {
    return result;
  }

  try {
    const cacheNames = await caches.keys();
    for (const cacheName of cacheNames) {
      // Transformers.js stores fetched weights in 'transformers-cache'
      if (!cacheName.toLowerCase().includes('transformers') && !cacheName.toLowerCase().includes('onnx')) {
        continue;
      }
      const cache = await caches.open(cacheName);
      const keys = await cache.keys();
      for (const req of keys) {
        for (const m of LOCAL_WHISPER_MODELS) {
          if (req.url.includes(m.id)) {
            const resp = await cache.match(req);
            const lenHeader = resp?.headers.get('content-length');
            const len = lenHeader ? Number(lenHeader) || 0 : 0;
            result[m.id].fileCount += 1;
            result[m.id].cachedBytes += len;
          }
        }
      }
    }
    for (const m of LOCAL_WHISPER_MODELS) {
      // A complete Whisper ONNX cache holds multiple files (config, tokenizer, encoder, decoder)
      result[m.id].cached = result[m.id].fileCount >= 3;
    }
  } catch {
    // Cache inspection may fail in private browsing restrictions
  }
  return result;
}

export async function deleteCachedModel(modelId: string): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  let removed = 0;
  const cacheNames = await caches.keys();
  for (const cacheName of cacheNames) {
    if (!cacheName.toLowerCase().includes('transformers') && !cacheName.toLowerCase().includes('onnx')) {
      continue;
    }
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    for (const req of keys) {
      if (req.url.includes(modelId)) {
        const deleted = await cache.delete(req);
        if (deleted) removed += 1;
      }
    }
  }
  return removed;
}
