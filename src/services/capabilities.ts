export interface BrowserCapabilities {
  webGpu: boolean;
  webGpuAdapterName: string | null;
  webAssembly: boolean;
  webWorkers: boolean;
  indexedDb: boolean;
  opfs: boolean;
  serviceWorker: boolean;
  cacheApi: boolean;
  persistentStorageSupported: boolean;
  isPersisted: boolean;
  isStandalone: boolean;
  online: boolean;
  preferredBackend: 'webgpu' | 'wasm' | 'unavailable';
  deviceMemoryGb: number | null;
}

export async function detectBrowserCapabilities(): Promise<BrowserCapabilities> {
  const hasWindow = typeof window !== 'undefined';
  const hasNav = typeof navigator !== 'undefined';

  let webGpu = false;
  let webGpuAdapterName: string | null = null;
  if (hasNav && 'gpu' in navigator) {
    try {
      const gpu = (navigator as unknown as {
        gpu?: { requestAdapter: () => Promise<{ info?: { description?: string; vendor?: string } } | null> };
      }).gpu;
      const adapter = gpu ? await gpu.requestAdapter() : null;
      if (adapter) {
        webGpu = true;
        webGpuAdapterName = adapter.info?.description || adapter.info?.vendor || 'Compatible WebGPU Adapter';
      }
    } catch {
      webGpu = false;
    }
  }

  const webAssembly = typeof WebAssembly !== 'undefined';
  const webWorkers = typeof Worker !== 'undefined';
  const indexedDb = typeof indexedDB !== 'undefined';
  const opfs = hasNav && 'storage' in navigator && typeof navigator.storage.getDirectory === 'function';
  const serviceWorker = hasNav && 'serviceWorker' in navigator;
  const cacheApi = typeof caches !== 'undefined';
  const persistentStorageSupported =
    hasNav && 'storage' in navigator && typeof navigator.storage.persist === 'function';

  let isPersisted = false;
  if (hasNav && 'storage' in navigator && typeof navigator.storage.persisted === 'function') {
    try {
      isPersisted = await navigator.storage.persisted();
    } catch {
      isPersisted = false;
    }
  }

  const isStandalone = hasWindow
    ? window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    : false;

  const deviceMemoryGb =
    hasNav && 'deviceMemory' in navigator
      ? Number((navigator as unknown as { deviceMemory?: number }).deviceMemory || 0) || null
      : null;

  const preferredBackend: BrowserCapabilities['preferredBackend'] = webGpu
    ? 'webgpu'
    : webAssembly
    ? 'wasm'
    : 'unavailable';

  return {
    webGpu,
    webGpuAdapterName,
    webAssembly,
    webWorkers,
    indexedDb,
    opfs,
    serviceWorker,
    cacheApi,
    persistentStorageSupported,
    isPersisted,
    isStandalone,
    online: hasNav ? navigator.onLine : true,
    preferredBackend,
    deviceMemoryGb,
  };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage || typeof navigator.storage.persist !== 'function') {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function isOpfsFileAccessible(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage || typeof navigator.storage.getDirectory !== 'function') {
    return false;
  }
  try {
    const dir = await navigator.storage.getDirectory();
    return Boolean(dir);
  } catch {
    return false;
  }
}
