import { describe, expect, it } from 'vitest';
import { DEFAULT_BINDINGS } from '../../src/input/bindings';
import { InputManager } from '../../src/input/InputManager';
import {
  SETTINGS_STORAGE_KEY,
  SETTINGS_VERSION,
  SettingsStore,
  defaultSettings,
  findBindingConflict,
  sanitizeSettings,
  type SettingsStorage,
} from '../../src/save/SettingsStore';

class MemoryStorage implements SettingsStorage {
  readonly values = new Map<string, string>();
  read(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  write(key: string, value: string): void {
    this.values.set(key, value);
  }
}

describe('SettingsStore', () => {
  it('keeps player preferences out of the save-slot key space', () => {
    const storage = new MemoryStorage();
    const settings = new SettingsStore(storage);
    settings.setMusicVolume(40);

    expect(SETTINGS_STORAGE_KEY).toBe('atp:settings');
    expect(SETTINGS_STORAGE_KEY.startsWith('atp:save:')).toBe(false);
    const persisted = JSON.parse(storage.values.get(SETTINGS_STORAGE_KEY) ?? '{}') as {
      version?: number;
      musicVolume?: number;
    };
    expect(persisted.version).toBe(SETTINGS_VERSION);
    expect(persisted.musicVolume).toBe(40);
  });

  it('round-trips volume, reduce-shake and remapped controls', () => {
    const storage = new MemoryStorage();
    const settings = new SettingsStore(storage);
    settings.setSfxVolume(25);
    settings.setReduceScreenShake(true);
    expect(settings.setBinding('interact', ['KeyF']).ok).toBe(true);

    const reloaded = new SettingsStore(storage);
    expect(reloaded.get().sfxVolume).toBe(25);
    expect(reloaded.get().reduceScreenShake).toBe(true);
    expect(reloaded.get().bindings.interact).toEqual(['KeyF']);
  });

  it('clamps volume values and refuses a key already owned by another action', () => {
    const settings = new SettingsStore();
    settings.setMusicVolume(400);
    settings.setSfxVolume(-5);
    expect(settings.get().musicVolume).toBe(100);
    expect(settings.get().sfxVolume).toBe(0);

    const result = settings.setBinding('interact', ['KeyJ']);
    expect(result).toEqual({ ok: false, conflict: 'attack' });
    expect(settings.get().bindings.interact).toEqual(DEFAULT_BINDINGS.interact);
  });

  it('falls back to every default when stored bindings conflict', () => {
    const raw = defaultSettings();
    raw.bindings.interact = [...raw.bindings.attack];
    const sanitized = sanitizeSettings(raw);

    expect(sanitized.bindings.interact).toEqual(DEFAULT_BINDINGS.interact);
    expect(sanitized.bindings.attack).toEqual(DEFAULT_BINDINGS.attack);
  });

  it('ignores corrupt storage instead of failing to boot', () => {
    const storage = new MemoryStorage();
    storage.write(SETTINGS_STORAGE_KEY, '{not json');
    expect(new SettingsStore(storage).get()).toEqual(defaultSettings());
  });

  it('applies persisted bindings to the input manager', () => {
    const settings = new SettingsStore();
    settings.setBinding('interact', ['KeyF']);
    const input = new InputManager(settings.get().bindings);
    expect(input.isDown('interact')).toBe(false);
    expect(input.hasBinding('KeyF')).toBe(true);
    expect(input.hasBinding('KeyE')).toBe(false);
  });

  it('reports the owning action for a conflicting key', () => {
    expect(findBindingConflict(DEFAULT_BINDINGS, 'interact', 'KeyD')).toBe('move_right');
    expect(findBindingConflict(DEFAULT_BINDINGS, 'interact', 'KeyE')).toBeUndefined();
  });

  it('restores defaults on reset', () => {
    const settings = new SettingsStore(new MemoryStorage());
    settings.setMusicVolume(10);
    settings.setReduceScreenShake(true);
    const restored = settings.reset();
    expect(restored).toEqual(defaultSettings());
  });
});
