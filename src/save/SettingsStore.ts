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

/** Sanitasi: clamp volume, normalisasi kode tombol; binding bentrok/tidak lengkap -> default semua. */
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
    const candidate = {} as Bindings;
    let valid = true;
    const used = new Map<string, InputAction>();
    for (const action of INPUT_ACTIONS) {
      const rawKeys = (rb as Record<string, unknown>)[action];
      if (!Array.isArray(rawKeys)) {
        valid = false;
        break;
      }
      const keys: string[] = [];
      for (const k of rawKeys) {
        if (typeof k !== 'string') {
          valid = false;
          break;
        }
        const code = k.trim();
        if (!code || code.length > 40) continue;
        if (keys.includes(code)) continue;
        const owner = used.get(code);
        if (owner && owner !== action) {
          valid = false;
          break;
        }
        used.set(code, action);
        keys.push(code);
      }
      if (!valid || keys.length === 0) {
        valid = false;
        break;
      }
      candidate[action] = keys;
    }
    if (valid) bindings = candidate;
  } else if (rb !== undefined) {
    bindings = defaultBindings();
  }
  return { version: 1, musicVolume, sfxVolume, reduceScreenShake, bindings };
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
