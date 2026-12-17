// Penyimpanan key-value dengan pilihan backend: IndexedDB -> localStorage -> memori.
import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval';

export type StorageBackend = 'indexeddb' | 'localstorage' | 'memory';

export class KeyValueStore {
  private mem = new Map<string, unknown>();
  private resolvedBackend: StorageBackend | null = null;

  get backend(): StorageBackend {
    return this.resolvedBackend ?? 'memory';
  }

  private resolveBackendSync(): void {
    if (this.resolvedBackend !== null) return;
    this.resolvedBackend = 'memory';
  }

  private async ensureBackend(): Promise<StorageBackend> {
    if (this.resolvedBackend !== null) return this.resolvedBackend;
    if (typeof indexedDB !== 'undefined') {
      try {
        await idbSet('__atp_probe', 1);
        await idbDel('__atp_probe');
        this.resolvedBackend = 'indexeddb';
        return 'indexeddb';
      } catch {
        // lanjut ke localStorage
      }
    }
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('__atp_probe', '1');
        localStorage.removeItem('__atp_probe');
        this.resolvedBackend = 'localstorage';
        return 'localstorage';
      } catch {
        // lanjut ke memori
      }
    }
    this.resolveBackendSync();
    return 'memory';
  }

  async get<T>(key: string): Promise<T | undefined> {
    const backend = await this.ensureBackend();
    if (backend === 'indexeddb') {
      try {
        return (await idbGet(key)) as T | undefined;
      } catch {
        this.resolvedBackend = null;
      }
    }
    if (backend === 'localstorage') {
      try {
        const raw = localStorage.getItem(key);
        return raw === null ? undefined : (JSON.parse(raw) as T);
      } catch {
        return undefined;
      }
    }
    return this.mem.get(key) as T | undefined;
  }

  async set(key: string, value: unknown): Promise<boolean> {
    const backend = await this.ensureBackend();
    if (backend === 'indexeddb') {
      try {
        await idbSet(key, value);
        return true;
      } catch {
        this.resolvedBackend = null;
      }
    }
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        this.resolvedBackend = this.resolvedBackend === 'memory' ? 'memory' : 'localstorage';
        return true;
      } catch {
        // lanjut ke memori
      }
    }
    if (this.resolvedBackend !== 'localstorage' && this.resolvedBackend !== 'indexeddb') {
      this.mem.set(key, value);
      this.resolvedBackend = 'memory';
    }
    return true;
  }

  async del(key: string): Promise<void> {
    const backend = await this.ensureBackend();
    if (backend === 'indexeddb') {
      try {
        await idbDel(key);
        return;
      } catch {
        this.resolvedBackend = null;
      }
    }
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(key);
      } catch {
        // abaikan
      }
    }
    this.mem.delete(key);
  }
}
