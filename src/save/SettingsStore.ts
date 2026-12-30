// Pengaturan pemain: volume, remap tombol, kurangi guncangan layar. Kunci "atp:settings" terpisah dari save.
import { INPUT_ACTIONS, defaultBindings, type Bindings, type InputAction } from '@/input/bindings';
import { clamp } from '@/utils/math';
import type { KeyValueStore } from './KeyValueStore';

export const SETTINGS_KEY = 'atp:settings';

export interface Settings {
  version: 1;
  musicVolume: number;
  sfxVolume: number;
  reduceScreenShake: boolean;
  bindings: Bindings;
}

export type SetBindingResult =
  | { ok: true; settings: Settings }
  | { ok: false; reason: 'conflict' | 'invalid'; conflictAction?: InputAction; settings: Settings };

export function defaultSettings(): Settings {
  return {
    version: 1,
    musicVolume: 70,
    sfxVolume: 80,
    reduceScreenShake: false,
    bindings: defaultBindings(),
  };
}

/** Sanitasi: clamp volume; binding tersimpan yang valid dipertahankan per aksi (merge), aksi hilang/bentrok kembali ke default miliknya. */
export function sanitizeSettings(raw: unknown): Settings {
  const def = defaultSettings();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return def;
  const r = raw as Record<string, unknown>;
  const musicVolume = typeof r.musicVolume === 'number' && Number.isFinite(r.musicVolume) ? clamp(Math.round(r.musicVolume), 0, 100) : def.musicVolume;
  const sfxVolume = typeof r.sfxVolume === 'number' && Number.isFinite(r.sfxVolume) ? clamp(Math.round(r.sfxVolume), 0, 100) : def.sfxVolume;
  const reduceScreenShake = typeof r.reduceScreenShake === 'boolean' ? r.reduceScreenShake : def.reduceScreenShake;

  let bindings: Bindings = defaultBindings();
  const rb = r.bindings;
  if (rb && typeof rb === 'object' && !Array.isArray(rb)) {
    // Merge per aksi: binding tersimpan yang valid dipertahankan; aksi yang
    // hilang/bentrok hanya kembali ke default miliknya (binding pemain lama
    // tidak hilang hanya karena ada aksi baru).
    const candidate = {} as Bindings;
    const used = new Map<string, InputAction>();
    for (const action of INPUT_ACTIONS) {
      const saved = sanitizeSavedBinding((rb as Record<string, unknown>)[action], action, used);
      candidate[action] = saved ?? defaultForAction(action, used);
    }
    bindings = candidate;
  } else if (rb !== undefined) {
    bindings = defaultBindings();
  }
  return { version: 1, musicVolume, sfxVolume, reduceScreenShake, bindings };
}

/** Validasi satu binding tersimpan; kembalikan keys bersih atau null bila tidak layak dipakai. */
function sanitizeSavedBinding(rawKeys: unknown, action: InputAction, used: Map<string, InputAction>): string[] | null {
  if (!Array.isArray(rawKeys)) return null;
  const keys: string[] = [];
  for (const k of rawKeys) {
    if (typeof k !== 'string') return null;
    const code = k.trim();
    if (!code || code.length > 40) continue;
    if (keys.includes(code)) continue;
    const owner = used.get(code);
    if (owner && owner !== action) return null; // bentrok dengan aksi lain yang sudah dipertahankan
    used.set(code, action);
    keys.push(code);
  }
  return keys.length > 0 ? keys : null;
}

/** Binding default untuk satu aksi, dengan kode yang sudah dipakai aksi lain dibuang. */
function defaultForAction(action: InputAction, used: Map<string, InputAction>): string[] {
  const def = defaultBindings()[action];
  const free = def.filter((k) => {
    const owner = used.get(k);
    return !owner || owner === action;
  });
  return free.length > 0 ? free : def;
}

/** Pasang satu tombol ke aksi. Bentrok dengan aksi lain ditolak (tidak ditimpa diam-diam). */
export function withBinding(settings: Settings, action: InputAction, code: string): SetBindingResult {
  const clean = code.trim();
  if (!clean || clean.length > 40) return { ok: false, reason: 'invalid', settings };
  for (const other of INPUT_ACTIONS) {
    if (other !== action && settings.bindings[other].includes(clean)) {
      return { ok: false, reason: 'conflict', conflictAction: other, settings };
    }
  }
  const bindings: Bindings = { ...settings.bindings, [action]: [clean] };
  return { ok: true, settings: { ...settings, bindings } };
}

export class SettingsStore {
  private current: Settings = defaultSettings();

  constructor(private store: KeyValueStore) {}

  get value(): Settings {
    return this.current;
  }

  async load(): Promise<Settings> {
    try {
      const raw = await this.store.get<unknown>(SETTINGS_KEY);
      this.current = sanitizeSettings(raw);
    } catch {
      this.current = defaultSettings();
    }
    return this.current;
  }

  async save(next: Settings): Promise<Settings> {
    const clean = sanitizeSettings(next);
    this.current = clean;
    try {
      await this.store.set(SETTINGS_KEY, clean);
    } catch {
      // penyimpanan gagal: tetap pakai nilai di memori
    }
    return clean;
  }

  async setBinding(action: InputAction, code: string): Promise<SetBindingResult> {
    const res = withBinding(this.current, action, code);
    if (res.ok) await this.save(res.settings);
    return res;
  }

  async reset(): Promise<Settings> {
    return this.save(defaultSettings());
  }
}
