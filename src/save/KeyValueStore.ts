/**
 * Minimal string key/value store used by the save repository. IndexedDB is the
 * primary storage (ARCHITECT §3), with localStorage as the fallback when
 * IndexedDB is unavailable or blocked (private modes, disabled storage).
 */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/** localStorage-backed store; the baseline implementation and the fallback. */
export function createLocalStorageStore(): KeyValueStore | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    // Probe a throwaway key: Safari private mode only fails on write.
    const probe = 'atp:probe';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return {
      async get(key) {
        return localStorage.getItem(key);
      },
      async set(key, value) {
        localStorage.setItem(key, value);
      },
      async remove(key) {
        localStorage.removeItem(key);
      },
    };
  } catch {
    return null;
  }
}

/** IndexedDB-backed store; returns null when the API is unusable. */
export function createIndexedDbStore(): KeyValueStore | null {
  const database = typeof indexedDB === 'undefined' ? null : indexedDB;
  if (!database) return null;

  const STORE_NAME = 'saves';
  const open = (): Promise<IDBDatabase> =>
    new Promise((resolve, reject) => {
      const request = database.open('atp-saves', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed.'));
    });

  const run = <T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> =>
    open().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const transaction = db.transaction(STORE_NAME, mode);
          const request = action(transaction.objectStore(STORE_NAME));
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
          transaction.oncomplete = () => db.close();
        }),
    );

  return {
    async get(key) {
      return (await run<string | undefined>('readonly', (store) => store.get(key))) ?? null;
    },
    async set(key, value) {
      await run('readwrite', (store) => store.put(value, key));
    },
    async remove(key) {
      await run('readwrite', (store) => store.delete(key));
    },
  };
}

export type StorageKind = 'indexeddb' | 'localstorage' | 'memory';

/**
 * Picks the best available store and records which one won, so the fallback
 * path is observable (and testable) instead of silent.
 */
export function resolveSaveStorage(): {
  store: KeyValueStore;
  kind: StorageKind;
} {
  const indexed = createIndexedDbStore();
  if (indexed) return { store: indexed, kind: 'indexeddb' };
  const local = createLocalStorageStore();
  if (local) return { store: local, kind: 'localstorage' };
  const memory = new Map<string, string>();
  return { kind: 'memory', store: inMemoryStore(memory) };
}

/** Volatile last-resort store: play continues, saves simply do not persist. */
export function inMemoryStore(map: Map<string, string> = new Map()): KeyValueStore {
  return {
    async get(key) {
      return map.get(key) ?? null;
    },
    async set(key, value) {
      map.set(key, value);
    },
    async remove(key) {
      map.delete(key);
    },
  };
}