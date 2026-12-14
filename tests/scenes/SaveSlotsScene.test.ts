import { describe, expect, it } from 'vitest';
import { Container, Text } from 'pixi.js';
import { EventBus } from '../../src/core/EventBus';
import type { GameEvents } from '../../src/core/Events';
import { GameClock } from '../../src/core/GameClock';
import { InputManager } from '../../src/input/InputManager';
import { inMemoryStore } from '../../src/save/KeyValueStore';
import { LocalSaveRepository } from '../../src/save/LocalSaveRepository';
import { SaveService } from '../../src/save/SaveService';
import { parseSaveData, type SaveData } from '../../src/save/schema';
import { MenuScene } from '../../src/scenes/MenuScene';
import { PauseScene } from '../../src/scenes/PauseScene';
import { SaveSlotsScene } from '../../src/scenes/SaveSlotsScene';
import type { Services } from '../../src/core/Services';

const save = (): SaveData =>
  parseSaveData({
    version: 1,
    meta: { savedAt: '2026-12-08T10:00:00.000Z', playTimeSec: 600, build: '0.1.0' },
    player: {
      areaId: 'area_guild',
      x: 32,
      y: 48,
      hp: 70,
      stamina: 100,
      level: 2,
      xp: 10,
    },
    equipment: { weapon: null, armor: null },
    bag: [null, null, null],
    flags: {},
    quests: {},
    journal: { collected: [] },
    world: { openedChests: [], defeatedBosses: [], takenPickups: [], litCampfires: [] },
    time: { day: 1, minute: 60 },
  });

const newServices = (): Services => ({
  bus: new EventBus<GameEvents>(),
  clock: new GameClock({ startTimeMs: 0, dayLengthMs: 1000 }),
  input: new InputManager(),
});

function texts(node: Container): string[] {
  const found: string[] = [];
  const stack: Container[] = [node];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current instanceof Text) found.push(current.text);
    for (const child of current.children) stack.push(child as Container);
  }
  return found;
}

describe('save/load panels', () => {
  it('lists three slot cards and reports an empty store', async () => {
    const services = newServices();
    const saves = new SaveService({
      repository: new LocalSaveRepository(inMemoryStore()),
      bus: services.bus,
    });
    const scene = new SaveSlotsScene(services, {
      save: saves,
      buildSave: () => save(),
      onLoad: () => {},
    });
    await scene.ready;

    const labels = texts(scene.view);
    expect(labels).toContain('Simpan / Muat');
    expect(labels).toContain('Slot 1');
    expect(labels.filter((label) => label === '— Slot kosong —')).toHaveLength(3);
  });

  it('saves into the selected slot and shows its summary', async () => {
    const services = newServices();
    const store = inMemoryStore();
    const saves = new SaveService({
      repository: new LocalSaveRepository(store),
      bus: services.bus,
    });
    const scene = new SaveSlotsScene(services, {
      save: saves,
      buildSave: () => save(),
      onLoad: () => {},
    });
    await scene.ready;

    await scene.saveSelectedSlot();

    expect(await store.get('atp:save:0')).not.toBeNull();
    expect(await saves.load(0)).not.toBeNull();
    // The panel confirms the save and fills the card with its summary.
    const labels = texts(scene.view);
    expect(labels).toContain('Permainan disimpan.');
    expect(labels.some((label) => label.startsWith('Lvl 2 ·'))).toBe(true);
  });

  it('offers export and import buttons for the three slots', async () => {
    const services = newServices();
    const saves = new SaveService({
      repository: new LocalSaveRepository(inMemoryStore()),
      bus: services.bus,
    });
    const scene = new SaveSlotsScene(services, {
      save: saves,
      buildSave: () => save(),
      onLoad: () => {},
    });
    await scene.ready;

    const labels = texts(scene.view);
    // One export and one import button per slot.
    expect(labels.filter((label) => label === 'Ekspor')).toHaveLength(3);
    expect(labels.filter((label) => label === 'Impor')).toHaveLength(3);
    expect(labels).toContain('Muat');
  });

  it('refuses to export an empty slot', async () => {
    const services = newServices();
    const saves = new SaveService({
      repository: new LocalSaveRepository(inMemoryStore()),
      bus: services.bus,
    });
    const scene = new SaveSlotsScene(services, {
      save: saves,
      buildSave: () => save(),
      onLoad: () => {},
    });
    await scene.ready;

    expect(await scene.exportSlot(0)).toBe(false);
    expect(texts(scene.view)).toContain('Slot 1 kosong — tidak ada yang diekspor.');
  });

  it('keeps the pause save row disabled until the world can produce a save', () => {
    const services = newServices();
    const disabled = new PauseScene(services, () => {}, { saveLoadEnabled: false });
    const enabled = new PauseScene(services, () => {}, { saveLoadEnabled: true });

    expect(texts(disabled.view)).toContain('⊘ Simpan — belum ada game');
    expect(texts(enabled.view)).toContain('Simpan / Muat');
  });

  it('shows which slot autosave will overwrite and reports a used slot', async () => {
    const services = newServices();
    const saves = new SaveService({
      repository: new LocalSaveRepository(inMemoryStore()),
      bus: services.bus,
    });
    const used: number[] = [];
    const scene = new SaveSlotsScene(services, {
      save: saves,
      buildSave: () => save(),
      onSlotUsed: (slot) => used.push(slot),
      autosaveSlot: 2,
    });
    await scene.ready;

    expect(texts(scene.view).some((label) => label.includes('Autosave'))).toBe(true);
    expect(texts(scene.view).some((label) => label.includes('Slot 3'))).toBe(true);

    await scene.saveSelectedSlot();
    expect(used).toEqual([0]);
  });

  it('keeps the main menu continue row disabled while no save exists', () => {
    const services = newServices();
    const menu = new MenuScene(services, () => {}, () => {});
    const labels = texts(menu.view);
    expect(labels).toContain('⊘ Lanjutkan — Belum ada save');
  });
});