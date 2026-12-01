import type { AppSettings, CircuitDocument, ValidationResult } from '../types/circuit';

const DB_NAME = 'circuitverse_db';
const DB_VERSION = 1;

export interface PracticeProgress {
  projectId: string;
  status: 'not_started' | 'in_progress' | 'completed';
  completedSteps: string[];
  completedAt?: string;
  lastResult?: ValidationResult;
  document?: CircuitDocument;
}

export interface ChallengeRecord {
  challengeId: string;
  status: 'available' | 'in_progress' | 'completed';
  attempts: number;
  completedAt?: string;
  solverVersion?: string;
  bestResult?: ValidationResult;
  snapshot?: CircuitDocument;
  activeDocument?: CircuitDocument;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  qualityMode: 'auto',
  reducedEffects: false,
  reducedMotion: false,
  defaultGridSize: 20,
  defaultSnap: true,
  prefer2DFallback: false,
};

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('projects')) {
          db.createObjectStore('projects', { keyPath: 'documentId' });
        }
        if (!db.objectStoreNames.contains('practice')) {
          db.createObjectStore('practice', { keyPath: 'projectId' });
        }
        if (!db.objectStoreNames.contains('challenges')) {
          db.createObjectStore('challenges', { keyPath: 'challengeId' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

// LocalStorage mirror fallback ensures tests and restricted environments also persist cleanly
function lsGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function lsSet(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota errors
  }
}

async function idbGetAll<T>(store: string, lsKey: string): Promise<T[]> {
  const db = await openDb();
  if (!db) return lsGet<T[]>(lsKey, []);
  return new Promise((resolve) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => resolve(lsGet<T[]>(lsKey, []));
  });
}

async function idbPut<T extends Record<string, unknown>>(
  store: string,
  value: T,
  lsKey: string,
  idField: keyof T
): Promise<void> {
  const list = lsGet<T[]>(lsKey, []);
  const idx = list.findIndex((x) => x[idField] === value[idField]);
  if (idx >= 0) list[idx] = value;
  else list.push(value);
  lsSet(lsKey, list);

  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

async function idbDelete(store: string, id: string, lsKey: string, idField: string): Promise<void> {
  const list = lsGet<Record<string, unknown>[]>(lsKey, []).filter((x) => x[idField] !== id);
  lsSet(lsKey, list);

  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export const storage = {
  async listProjects(): Promise<CircuitDocument[]> {
    const items = await idbGetAll<CircuitDocument>('projects', 'cv_projects');
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async saveProject(doc: CircuitDocument): Promise<CircuitDocument> {
    const next = { ...doc, updatedAt: new Date().toISOString() };
    await idbPut('projects', next as unknown as Record<string, unknown>, 'cv_projects', 'documentId');
    return next;
  },

  async getProject(documentId: string): Promise<CircuitDocument | undefined> {
    const list = await this.listProjects();
    return list.find((d) => d.documentId === documentId);
  },

  async deleteProject(documentId: string): Promise<void> {
    await idbDelete('projects', documentId, 'cv_projects', 'documentId');
  },

  saveAutosave(scope: string, doc: CircuitDocument): void {
    lsSet(`cv_autosave_${scope}`, { savedAt: new Date().toISOString(), doc });
  },

  loadAutosave(scope: string): { savedAt: string; doc: CircuitDocument } | null {
    return lsGet<{ savedAt: string; doc: CircuitDocument } | null>(`cv_autosave_${scope}`, null);
  },

  clearAutosave(scope: string): void {
    try {
      localStorage.removeItem(`cv_autosave_${scope}`);
    } catch {
      // ignore
    }
  },

  async listPracticeProgress(): Promise<PracticeProgress[]> {
    return idbGetAll<PracticeProgress>('practice', 'cv_practice');
  },

  async savePracticeProgress(p: PracticeProgress): Promise<void> {
    await idbPut('practice', p as unknown as Record<string, unknown>, 'cv_practice', 'projectId');
  },

  async listChallenges(): Promise<ChallengeRecord[]> {
    return idbGetAll<ChallengeRecord>('challenges', 'cv_challenges');
  },

  async saveChallenge(c: ChallengeRecord): Promise<void> {
    await idbPut('challenges', c as unknown as Record<string, unknown>, 'cv_challenges', 'challengeId');
  },

  loadSettings(): AppSettings {
    return { ...DEFAULT_SETTINGS, ...lsGet<Partial<AppSettings>>('cv_settings', {}) };
  },

  saveSettings(s: AppSettings): void {
    lsSet('cv_settings', s);
  },

  async resetAllProgress(): Promise<void> {
    lsSet('cv_practice', []);
    lsSet('cv_challenges', []);
    const db = await openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(['practice', 'challenges'], 'readwrite');
      tx.objectStore('practice').clear();
      tx.objectStore('challenges').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  },
};
