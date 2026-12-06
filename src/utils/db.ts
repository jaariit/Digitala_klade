import type { AppDataState } from '../types/models';
import { createSeedData } from './seedData';

const DB_NAME = 'furista-darba-klade-db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const STATE_KEY = 'primary_state';
const FALLBACK_LS_KEY = 'furista_darba_klade_fallback_v1';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB nav pieejama'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Neizdevās atvērt IndexedDB'));
  });
}

export async function loadAppState(): Promise<AppDataState> {
  try {
    const db = await openDatabase();
    const loaded = await new Promise<AppDataState | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => resolve(req.result as AppDataState | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();

    if (loaded && Array.isArray(loaded.shifts)) {
      return {
        ...loaded,
        settings: {
          ...loaded.settings,
          fuelTrackingEnabled: loaded.settings?.fuelTrackingEnabled ?? false,
        },
      };
    }
  } catch {
    // Fallback to localStorage if IndexedDB fails
    try {
      const raw = window.localStorage.getItem(FALLBACK_LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppDataState;
        if (parsed && Array.isArray(parsed.shifts)) {
          return {
            ...parsed,
            settings: {
              ...parsed.settings,
              fuelTrackingEnabled: parsed.settings?.fuelTrackingEnabled ?? false,
            },
          };
        }
      }
    } catch {
      // Ignore
    }
  }

  // First-run seed so all views (map, calendar, EU rules, trailers, stats) are ready offline
  const seed = createSeedData();
  await saveAppState(seed);
  return seed;
}

export async function saveAppState(state: AppDataState): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(state, STATE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    try {
      window.localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage error
    }
  }
}
