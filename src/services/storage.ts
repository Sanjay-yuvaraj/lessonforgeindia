import type {
  MediaAsset,
  Project,
  ProjectWorkspaceData,
  StorageEstimateInfo,
} from '../types/studio';
import { DEFAULT_SILENCE_CONFIG, DEFAULT_SUBTITLE_STYLE } from '../types/studio';

const DB_NAME = 'lessonforge_db';
const DB_VERSION = 1;

const STORE_PROJECTS = 'projects';
const STORE_WORKSPACES = 'workspaces';
const STORE_MEDIA_BLOBS = 'mediaBlobs';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_WORKSPACES)) {
        db.createObjectStore(STORE_WORKSPACES, { keyPath: 'project.id' });
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA_BLOBS)) {
        db.createObjectStore(STORE_MEDIA_BLOBS);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open local storage database.'));
  });
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Storage operation failed.'));
  });
}

function txComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Storage transaction failed.'));
    tx.onabort = () => reject(tx.error || new Error('Storage transaction aborted (quota may be full).'));
  });
}

export interface ProjectStorageAdapter {
  listProjects(): Promise<Project[]>;
  saveWorkspace(workspace: ProjectWorkspaceData): Promise<void>;
  loadWorkspace(projectId: string): Promise<ProjectWorkspaceData | null>;
  deleteProject(projectId: string): Promise<void>;
  saveMediaBlob(assetId: string, blob: Blob): Promise<void>;
  getMediaBlob(assetId: string): Promise<Blob | null>;
  deleteMediaBlob(assetId: string): Promise<void>;
  clearAllData(): Promise<void>;
  getStorageEstimate(): Promise<StorageEstimateInfo>;
}

export function createEmptyWorkspace(project: Project): ProjectWorkspaceData {
  return {
    project,
    mediaAssets: [],
    transcript: [],
    editDecisions: [],
    pauses: [],
    subtitles: [],
    subtitleStyle: { ...DEFAULT_SUBTITLE_STYLE },
    overlays: [],
    chapters: [],
    markers: [],
    analysis: null,
    aiContent: null,
    exports: [],
    silenceConfig: { ...DEFAULT_SILENCE_CONFIG },
  };
}

class IndexedDbStorageAdapter implements ProjectStorageAdapter {
  async listProjects(): Promise<Project[]> {
    const db = await openDatabase();
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const store = tx.objectStore(STORE_PROJECTS);
    const items = (await idbRequest(store.getAll())) as Project[];
    db.close();
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async saveWorkspace(workspace: ProjectWorkspaceData): Promise<void> {
    const updated: ProjectWorkspaceData = {
      ...workspace,
      project: { ...workspace.project, updatedAt: Date.now() },
    };
    const db = await openDatabase();
    const tx = db.transaction([STORE_PROJECTS, STORE_WORKSPACES], 'readwrite');
    tx.objectStore(STORE_PROJECTS).put(updated.project);
    tx.objectStore(STORE_WORKSPACES).put(updated);
    await txComplete(tx);
    db.close();
  }

  async loadWorkspace(projectId: string): Promise<ProjectWorkspaceData | null> {
    const db = await openDatabase();
    const tx = db.transaction(STORE_WORKSPACES, 'readonly');
    const result = (await idbRequest(tx.objectStore(STORE_WORKSPACES).get(projectId))) as
      | ProjectWorkspaceData
      | undefined;
    db.close();
    return result || null;
  }

  async deleteProject(projectId: string): Promise<void> {
    const ws = await this.loadWorkspace(projectId);
    const mediaIds = (ws?.mediaAssets || []).map((m: MediaAsset) => m.id);
    const db = await openDatabase();
    const tx = db.transaction([STORE_PROJECTS, STORE_WORKSPACES, STORE_MEDIA_BLOBS], 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(projectId);
    tx.objectStore(STORE_WORKSPACES).delete(projectId);
    const blobStore = tx.objectStore(STORE_MEDIA_BLOBS);
    for (const id of mediaIds) {
      blobStore.delete(id);
    }
    await txComplete(tx);
    db.close();
  }

  async saveMediaBlob(assetId: string, blob: Blob): Promise<void> {
    const db = await openDatabase();
    try {
      const tx = db.transaction(STORE_MEDIA_BLOBS, 'readwrite');
      tx.objectStore(STORE_MEDIA_BLOBS).put(blob, assetId);
      await txComplete(tx);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'QuotaExceededError') {
        throw new Error(
          'Browser storage quota exceeded. Delete unused projects or free disk space before uploading larger files.'
        );
      }
      throw err;
    } finally {
      db.close();
    }
  }

  async getMediaBlob(assetId: string): Promise<Blob | null> {
    const db = await openDatabase();
    const tx = db.transaction(STORE_MEDIA_BLOBS, 'readonly');
    const result = await idbRequest(tx.objectStore(STORE_MEDIA_BLOBS).get(assetId));
    db.close();
    return result instanceof Blob ? result : null;
  }

  async deleteMediaBlob(assetId: string): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction(STORE_MEDIA_BLOBS, 'readwrite');
    tx.objectStore(STORE_MEDIA_BLOBS).delete(assetId);
    await txComplete(tx);
    db.close();
  }

  async clearAllData(): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction([STORE_PROJECTS, STORE_WORKSPACES, STORE_MEDIA_BLOBS], 'readwrite');
    tx.objectStore(STORE_PROJECTS).clear();
    tx.objectStore(STORE_WORKSPACES).clear();
    tx.objectStore(STORE_MEDIA_BLOBS).clear();
    await txComplete(tx);
    db.close();
  }

  async getStorageEstimate(): Promise<StorageEstimateInfo> {
    const opfsSupported =
      typeof navigator !== 'undefined' &&
      'storage' in navigator &&
      typeof navigator.storage.getDirectory === 'function';

    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
      try {
        const est = await navigator.storage.estimate();
        return {
          usageBytes: est.usage || 0,
          quotaBytes: est.quota || 0,
          supported: true,
          opfsSupported,
        };
      } catch {
        // Fallback below
      }
    }
    return {
      usageBytes: 0,
      quotaBytes: 0,
      supported: false,
      opfsSupported,
    };
  }
}

export const storageAdapter: ProjectStorageAdapter = new IndexedDbStorageAdapter();
