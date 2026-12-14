import { afterEach, describe, expect, it } from 'vitest';
import {
  createIndexedDbStore,
  createLocalStorageStore,
  inMemoryStore,
  resolveSaveStorage,
} from '../../src/save/KeyValueStore';

type Globals = Record<string, unknown>;

const globals = globalThis as unknown as Globals;

afterEach(() => {
  delete globals.localStorage;
  delete globals.indexedDB;
});

function fakeLocalStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => void map.delete(key),
    setItem: (key: string, value: string) => void map.set(key, value),
  } as Storage;
}

describe('save storage selection', () => {
  it('prefers IndexedDB when the API is available', () => {
    globals.indexedDB = {} as unknown as IDBFactory;
    globals.localStorage = fakeLocalStorage();
    expect(resolveSaveStorage().kind).toBe('indexeddb');
  });

  it('falls back to localStorage when IndexedDB is missing', () => {
    globals.localStorage = fakeLocalStorage();
    expect(resolveSaveStorage().kind).toBe('localstorage');
  });

  it('falls back to memory when no browser storage is available', () => {
    expect(resolveSaveStorage().kind).toBe('memory');
  });

  it('reports no localStorage store when writes throw (private mode)', () => {
    globals.localStorage = {
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
      getItem: () => null,
    } as unknown as Storage;
    expect(createLocalStorageStore()).toBeNull();
    expect(resolveSaveStorage().kind).toBe('memory');
  });

  it('reports no IndexedDB store when the API is missing', () => {
    expect(createIndexedDbStore()).toBeNull();
  });
});

describe('in-memory store', () => {
  it('round-trips and removes values', async () => {
    const store = inMemoryStore();
    await store.set('atp:save:0', '{}');
    expect(await store.get('atp:save:0')).toBe('{}');
    await store.remove('atp:save:0');
    expect(await store.get('atp:save:0')).toBeNull();
  });
});