import { Container, Text } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus';
import type { GameEvents } from '../../src/core/Events';
import { GameClock } from '../../src/core/GameClock';
import { InputManager } from '../../src/input/InputManager';
import { inMemoryStore } from '../../src/save/KeyValueStore';
import { LocalSaveRepository } from '../../src/save/LocalSaveRepository';
import { SaveService } from '../../src/save/SaveService';
import { parseSaveData, type SaveData } from '../../src/save/schema';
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

function labelsOf(root: Container): string[] {
  const found: string[] = [];
  const stack: Container[] = [root];
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node instanceof Text) found.push(node.text);
    for (const child of node.children) stack.push(child as Container);
  }
  return found;
}

function makePanel(
  services: Services,
  options: {
    buildSave?: () => SaveData | null;
    onSlotUsed?: (slot: number) => void;
    autosaveSlot?: number;
  } = {},
): { scene: SaveSlotsScene; saves: SaveService } {
  const saves = new SaveService({
    repository: new LocalSaveRepository(inMemoryStore()),
    bus: services.bus,
  });
  const scene = new SaveSlotsScene(services, {
    save: saves,
    buildSave: options.buildSave ?? (() => save()),
    onSlotUsed: options.onSlotUsed,
    autosaveSlot: options.autosaveSlot,
  });
  return { scene, saves };
}

describe('save/load panel', () => {
  it('lists three slot cards and reports an empty store', async () => {
    const services = newServices();
    const { scene } = makePanel(services);
    await scene.ready;

    const labels = labelsOf(scene.view);
    expect(labels).toContain('Simpan / Muat');
    expect(labels).toContain('Slot 1');
    expect(labels.filter((label) => label === '— Slot kosong —')).toHaveLength(3);
  });

  it('saves into the selected slot and confirms it', async () => {
    const services = newServices();
    const { scene, saves } = makePanel(services);
    await scene.ready;

    await scene.saveSelectedSlot();

    expect(await saves.load(0)).not.toBeNull();
    const labels = labelsOf(scene.view);
    expect(labels).toContain('Permainan disimpan.');
    expect(labels.some((label) => label.startsWith('Lvl 2 ·'))).toBe(true);
  });

  it('offers export and import buttons for the three slots', async () => {
    const services = newServices();
    const { scene } = makePanel(services);
    await scene.ready;

    const labels = labelsOf(scene.view);
    expect(labels.filter((label) => label === 'Ekspor')).toHaveLength(3);
    expect(labels.filter((label) => label === 'Impor')).toHaveLength(3);
    expect(labels).toContain('Muat');
  });

  it('refuses to export an empty slot', async () => {
    const services = newServices();
    const { scene } = makePanel(services);
    await scene.ready;

    expect(await scene.exportSlot(0)).toBe(false);
    expect(labelsOf(scene.view)).toContain('Slot 1 kosong — tidak ada yang diekspor.');
  });

  it('shows which slot autosave will overwrite and reports a used slot', async () => {
    const services = newServices();
    const used: number[] = [];
    const { scene } = makePanel(services, {
      autosaveSlot: 2,
      onSlotUsed: (slot) => used.push(slot),
    });
    await scene.ready;

    const labels = labelsOf(scene.view);
    expect(labels.some((label) => label.includes('Autosave'))).toBe(true);
    expect(labels.some((label) => label.includes('Slot 3'))).toBe(true);

    await scene.saveSelectedSlot();
    expect(used).toEqual([0]);
  });
});