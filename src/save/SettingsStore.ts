import { DEFAULT_BINDINGS, INPUT_ACTIONS, type InputAction } from '../input/bindings';

/**
 * Player preferences live under their own storage key, separate from save
 * slots (`atp:save:<slot>`), per ARCHITECT §14.2. Losing a save must never
 * reset controls or volume, and clearing settings must never touch progress.
 */
export const SETTINGS_STORAGE_KEY = 'atp:settings';
export const SETTINGS_VERSION = 1;

export type Bindings = Record<InputAction, string[]>;

export interface GameSettings {
  version: number;
  musicVolume: number;
  sfxVolume: number;
  reduceScreenShake: boolean;
  bindings: Bindings;
}

export interface SettingsStorage {
  read(key: string): string | null;
  write(key: string, value: string): void;
}

export function cloneBindings(
  source: Readonly<Record<InputAction, readonly string[]>>,
): Bindings {
  return Object.fromEntries(
    INPUT_ACTIONS.map((action) => [action, [...source[action]]]),
  ) as Bindings;
}

export function defaultSettings(): GameSettings {
  return {
    version: SETTINGS_VERSION,
    musicVolume: 70,
    sfxVolume: 80,
    reduceScreenShake: false,
    bindings: cloneBindings(DEFAULT_BINDINGS),
  };
}

function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function normalizeCodes(codes: unknown, fallback: readonly string[]): string[] {
  if (!Array.isArray(codes)) return [...fallback];
  const normalized: string[] = [];
  for (const code of codes) {
    if (typeof code !== 'string' || code.length === 0) continue;
    if (!normalized.includes(code)) normalized.push(code);
  }
  return normalized.length > 0 ? normalized : [...fallback];
}

/**
 * Returns the action (other than `action`) that already owns `code`.
 * Used by the settings UI to explain a conflict before it is applied.
 */
export function findBindingConflict(
  bindings: Readonly<Record<InputAction, readonly string[]>>,
  action: InputAction,
  code: string,
): InputAction | undefined {
  if (!code) return undefined;
  return INPUT_ACTIONS.find(
    (candidate) => candidate !== action && bindings[candidate].includes(code),
  );
}

function hasConflicts(bindings: Bindings): boolean {
  const seen = new Set<string>();
  for (const action of INPUT_ACTIONS) {
    for (const code of bindings[action]) {
      if (seen.has(code)) return true;
      seen.add(code);
    }
  }
  return false;
}

/**
 * Accepts unknown JSON from storage and always returns a complete, safe
 * settings object. Conflicting remaps fall back to all defaults instead of
 * leaving one action unusable.
 */
export function sanitizeSettings(raw: unknown): GameSettings {
  const fallback = defaultSettings();
  if (!raw || typeof raw !== 'object') return fallback;
  const record = raw as Record<string, unknown>;

  const bindings = cloneBindings(DEFAULT_BINDINGS);
  if (record.bindings && typeof record.bindings === 'object') {
    const rawBindings = record.bindings as Record<string, unknown>;
    for (const action of INPUT_ACTIONS) {
      bindings[action] = normalizeCodes(rawBindings[action], DEFAULT_BINDINGS[action]);
    }
  }

  return {
    version: SETTINGS_VERSION,
    musicVolume: clampVolume(record.musicVolume, fallback.musicVolume),
    sfxVolume: clampVolume(record.sfxVolume, fallback.sfxVolume),
    reduceScreenShake:
      typeof record.reduceScreenShake === 'boolean'
        ? record.reduceScreenShake
        : fallback.reduceScreenShake,
    bindings: hasConflicts(bindings) ? cloneBindings(DEFAULT_BINDINGS) : bindings,
  };
}

export interface BindingChangeResult {
  ok: boolean;
  conflict?: InputAction;
}

/** Mutable, persisted settings used by the settings panel and the game loop. */
export class SettingsStore {
  private current: GameSettings;
  private readonly storage: SettingsStorage | undefined;

  constructor(storage?: SettingsStorage) {
    this.storage = storage;
    this.current = this.load();
  }

  get(): Readonly<GameSettings> {
    return this.current;
  }

  setMusicVolume(volume: number): void {
    this.current.musicVolume = clampVolume(volume, this.current.musicVolume);
    this.persist();
  }

  setSfxVolume(volume: number): void {
    this.current.sfxVolume = clampVolume(volume, this.current.sfxVolume);
    this.persist();
  }

  setReduceScreenShake(reduce: boolean): void {
    this.current.reduceScreenShake = reduce;
    this.persist();
  }

  /** Replaces one action's bindings; refuses a code owned by another action. */
  setBinding(action: InputAction, codes: readonly string[]): BindingChangeResult {
    const normalized = [...new Set(codes.filter((code) => code.length > 0))];
    if (normalized.length === 0) return { ok: false };
    for (const code of normalized) {
      const conflict = findBindingConflict(this.current.bindings, action, code);
      if (conflict) return { ok: false, conflict };
    }
    this.current.bindings[action] = normalized;
    this.persist();
    return { ok: true };
  }

  replaceBindings(bindings: Readonly<Record<InputAction, readonly string[]>>): void {
    this.current.bindings = cloneBindings(bindings);
    this.persist();
  }

  reset(): GameSettings {
    this.current = defaultSettings();
    this.persist();
    return this.current;
  }

  private load(): GameSettings {
    if (!this.storage) return defaultSettings();
    try {
      const raw = this.storage.read(SETTINGS_STORAGE_KEY);
      if (!raw) return defaultSettings();
      return sanitizeSettings(JSON.parse(raw) as unknown);
    } catch {
      // Corrupt or unreadable settings must not stop the game from booting.
      return defaultSettings();
    }
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      this.storage.write(SETTINGS_STORAGE_KEY, JSON.stringify(this.current));
    } catch {
      // Private-mode storage failures are non-fatal: keep in-memory values.
    }
  }
}

/** localStorage-backed storage, or undefined where storage is unavailable. */
export function createBrowserSettingsStorage(): SettingsStorage | undefined {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return undefined;
    return {
      read: (key) => storage.getItem(key),
      write: (key, value) => storage.setItem(key, value),
    };
  } catch {
    return undefined;
  }
}
