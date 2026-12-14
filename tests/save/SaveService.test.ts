import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus';
import type { GameEvents } from '../../src/core/Events';
import { inMemoryStore } from '../../src/save/KeyValueStore';
import { LocalSaveRepository } from '../../src/save/LocalSaveRepository';
import { SaveService } from '../../src/save/SaveService';
import { parseSaveData, type SaveData } from '../../src/save/schema';

const save = (): SaveData =>
  parseSaveData({
    version: 1,
    meta: { savedAt: '2026-12-08T10:00:00.000Z', playTimeSec: 60, build: '0.1.0' },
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
    flags: { cave_found: false },
    quests: {},
    journal: { collected: [] },
    world: { openedChests: [], defeatedBosses: [], takenPickups: [], litCampfires: [] },
    time: { day: 1, minute: 60 },
  });

const newService = () => {
  const bus = new EventBus<GameEvents>();
  const service = new SaveService({
    repository: new LocalSaveRepository(inMemoryStore()),
    bus,
  });
  return { bus, service };
};

describe('SaveService', () => {
  it('emits save:written with the slot after a successful write', async () => {
    const { bus, service } = newService();
    const seen: number[] = [];
    bus.on('save:written', (event) => seen.push(event.slot));

    const summary = await service.write(1, save());

    expect(seen).toEqual([1]);
    expect(summary).toMatchObject({ slot: 1, level: 2, areaId: 'area_guild' });
  });

  it('emits save:failed and writes nothing when the payload is invalid', async () => {
    const { bus, service } = newService();
    const reasons: string[] = [];
    bus.on('save:failed', (event) => reasons.push(event.reason));

    const summary = await service.write(0, { ...save(), version: 2 } as unknown as SaveData);

    expect(summary).toBeNull();
    expect(reasons).toHaveLength(1);
    expect(await service.read(0)).toBeNull();
  });

  it('emits save:loaded when a usable save is loaded', async () => {
    const { bus, service } = newService();
    await service.write(0, save());
    const loaded: number[] = [];
    bus.on('save:loaded', (event) => loaded.push(event.slot));

    const data = await service.load(0);

    expect(data?.player.areaId).toBe('area_guild');
    expect(loaded).toEqual([0]);
  });

  it('reports a corrupt slot as a failure instead of loading it', async () => {
    const { bus } = newService();
    const store = inMemoryStore();
    await store.set('atp:save:2', '{not json');
    const corrupt = new SaveService({ repository: new LocalSaveRepository(store), bus });
    const failures: number[] = [];
    bus.on('save:failed', (event) => failures.push(event.slot));

    expect(await corrupt.load(2)).toBeNull();
    expect(failures).toEqual([2]);
    // An empty slot is a plain null, not a failure.
    expect(await corrupt.load(1)).toBeNull();
  });

  it('emits save:deleted and ignores unknown slots', async () => {
    const { bus, service } = newService();
    await service.write(0, save());
    const deleted: number[] = [];
    bus.on('save:deleted', (event) => deleted.push(event.slot));

    expect(await service.remove(0)).toBe(true);
    expect(deleted).toEqual([0]);
    await service.remove(9);
    expect(await service.hasAnySave()).toBe(false);
  });

  it('exports and imports through the service, reporting failures', async () => {
    const { service } = newService();
    await service.write(0, save());

    const json = await service.exportJson(0);
    expect(json).toBeTypeOf('string');

    const imported = await service.importJson(1, json ?? '');
    expect(imported?.player.level).toBe(2);
    expect(await service.importJson(2, 'nope')).toBeNull();
  });

  it('reports whether any slot holds a save', async () => {
    const { service } = newService();
    expect(await service.hasAnySave()).toBe(false);
    await service.write(2, save());
    expect(await service.hasAnySave()).toBe(true);
  });
});