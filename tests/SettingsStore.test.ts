import { describe, it, expect } from 'vitest';
import { KeyValueStore } from '@/save/KeyValueStore';
import { SETTINGS_KEY, SettingsStore, defaultSettings, sanitizeSettings, withBinding } from '@/save/SettingsStore';
import { LocalSaveRepository } from '@/save/LocalSaveRepository';
import { createNewSave } from '@/save/newSave';
import { INPUT_ACTIONS, defaultBindings } from '@/input/bindings';

describe('SettingsStore', () => {
  it('kunci atp:settings terpisah dari save', async () => {
    expect(SETTINGS_KEY).toBe('atp:settings');
    const store = new KeyValueStore();
    const repo = new LocalSaveRepository(store);
    const settings = new SettingsStore(store);
    await settings.save(defaultSettings());
    await repo.write(0, createNewSave());
    await repo.delete(0);
    expect(await store.get(SETTINGS_KEY)).toBeTruthy();
  });

  it('clamp volume saat dibaca dan ditulis', async () => {
    const store = new KeyValueStore();
    const s = new SettingsStore(store);
    const clean = await s.save({ ...defaultSettings(), musicVolume: 500, sfxVolume: -20 });
    expect(clean.musicVolume).toBe(100);
    expect(clean.sfxVolume).toBe(0);
    await store.set(SETTINGS_KEY, { version: 1, musicVolume: 999, sfxVolume: 42, reduceScreenShake: true, bindings: defaultSettings().bindings });
    const loaded = await s.load();
    expect(loaded.musicVolume).toBe(100);
    expect(loaded.sfxVolume).toBe(42);
    expect(loaded.reduceScreenShake).toBe(true);
  });

  it('storage korup atau kosong jatuh ke default', async () => {
    const store = new KeyValueStore();
    await store.set(SETTINGS_KEY, 'rusak');
    const s = new SettingsStore(store);
    const loaded = await s.load();
    expect(loaded).toEqual(defaultSettings());
    await store.set(SETTINGS_KEY, null);
    expect(await s.load()).toEqual(defaultSettings());
  });

  it('binding bentrok di aksi itu saja jatuh ke default; aksi lain dipertahankan', () => {
    const b = { ...defaultBindings(), attack: ['KeyW'], dash: ['KeyL'] }; // KeyW juga move_up
    const clean = sanitizeSettings({ ...defaultSettings(), bindings: b });
    expect(clean.bindings.attack).toEqual(defaultBindings().attack);
    expect(clean.bindings.dash).toEqual(['KeyL']);
  });

  it('binding tidak lengkap diisi default untuk aksi itu saja', () => {
    const b = { ...defaultBindings(), dash: ['KeyL'] } as Record<string, string[]>;
    delete b.attack;
    const clean = sanitizeSettings({ ...defaultSettings(), bindings: b });
    expect(clean.bindings.attack).toEqual(defaultBindings().attack);
    expect(clean.bindings.dash).toEqual(['KeyL']);
  });

  it('remap bentrok ditolak tanpa mengubah setting', async () => {
    const s = new SettingsStore(new KeyValueStore());
    await s.load();
    const res = await s.setBinding('attack', 'KeyW');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe('conflict');
      expect(res.conflictAction).toBe('move_up');
    }
    expect(s.value.bindings.attack).toEqual(['KeyJ', 'KeyZ']);
  });

  it('remap valid langsung berlaku dan tersimpan', async () => {
    const store = new KeyValueStore();
    const s = new SettingsStore(store);
    await s.load();
    const res = await s.setBinding('attack', 'KeyF');
    expect(res.ok).toBe(true);
    expect(s.value.bindings.attack).toEqual(['KeyF']);
    const s2 = new SettingsStore(store);
    expect((await s2.load()).bindings.attack).toEqual(['KeyF']);
    // semua aksi tetap punya minimal satu tombol dan tidak ada tombol ganda
    const used = new Set<string>();
    for (const action of INPUT_ACTIONS) {
      expect(s2.value.bindings[action].length).toBeGreaterThan(0);
      for (const k of s2.value.bindings[action]) {
        expect(used.has(k)).toBe(false);
        used.add(k);
      }
    }
  });

  it('reset mengembalikan default', async () => {
    const s = new SettingsStore(new KeyValueStore());
    await s.load();
    await s.save({ ...s.value, musicVolume: 10, reduceScreenShake: true });
    const res = await s.reset();
    expect(res).toEqual(defaultSettings());
  });

  it('withBinding menolak kode kosong', () => {
    expect(withBinding(defaultSettings(), 'attack', '  ').ok).toBe(false);
  });

  it('default shortcut: Tas = B, Perlengkapan = I, Skill = Q', () => {
    const b = defaultBindings();
    expect(b.bag).toEqual(['KeyB']);
    expect(b.equipment).toEqual(['KeyI']);
    expect(b.skill).toEqual(['KeyQ']);
    const used = new Set<string>();
    for (const action of INPUT_ACTIONS) {
      for (const key of b[action]) {
        expect(used.has(key)).toBe(false);
        used.add(key);
      }
    }
  });

  it('settings lama tanpa binding equipment kembali ke default untuk equipment saja', () => {
    const old = { ...defaultSettings(), musicVolume: 35, bindings: { ...defaultBindings(), attack: ['KeyP'] } as Record<string, string[]> };
    delete old.bindings.equipment;
    const clean = sanitizeSettings(old);
    expect(clean.musicVolume).toBe(35);
    expect(clean.bindings.equipment).toEqual(defaultBindings().equipment);
    expect(clean.bindings.attack).toEqual(['KeyP']);
  });

  it('aksi skill baru: binding lama tanpa skill tetap menyimpan remap lain dan mendapat skill default', () => {
    const old = { ...defaultSettings(), bindings: { ...defaultBindings(), attack: ['KeyP'], dash: ['KeyL'] } as Record<string, string[]> };
    delete old.bindings.skill;
    const clean = sanitizeSettings(old);
    expect(clean.bindings.skill).toEqual(['KeyQ']);
    expect(clean.bindings.attack).toEqual(['KeyP']);
    expect(clean.bindings.dash).toEqual(['KeyL']);
  });

  it('binding skill kustom tersimpan tetap dipakai', () => {
    const withCustom = defaultSettings();
    withCustom.bindings.skill = ['KeyR'];
    const clean = sanitizeSettings(withCustom);
    expect(clean.bindings.skill).toEqual(['KeyR']);
  });

  it('konflik ke tombol skill ditolak', () => {
    const s = defaultSettings();
    const res = withBinding(s, 'attack', 'KeyQ');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.conflictAction).toBe('skill');
  });
});
