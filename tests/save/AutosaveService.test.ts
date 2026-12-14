import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus';
import type { GameEvents } from '../../src/core/Events';
import { AutosaveService } from '../../src/save/AutosaveService';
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
    flags: {},
    quests: {},
    journal: { collected: [] },
    world: { openedChests: [], defeatedBosses: [], takenPickups: [], litCampfires: [] },
    time: { day: 1, minute: 60 },
  });

function harness(buildSave: () => SaveData | null = () => save()) {
  const bus = new EventBus<GameEvents>();
  const save = new SaveService({
    repository: new LocalSaveRepository(inMemoryStore()),
    bus,
  });
  const written: number[] = [];
  const failed: string[] = [];
  bus.on('save:written', (event) => written.push(event.slot));
  bus.on('save:failed', (event) => failed.push(event.reason));
  const autosave = new AutosaveService({ save, bus, buildSave });
  return { bus, save, written, failed, autosave };
}

describe('AutosaveService', () => {
  it('saves on the documented area-change trigger', async () => {
    const { written, autosave } = harness();

    const summary = await autosave.request('area');

    expect(summary).toMatchObject({ slot: 0, areaId: 'area_guild' });
    expect(written).toEqual([0]);
  });

  it('writes into the slot the player is using', async () => {
    const { written, autosave, save } = harness();
    autosave.useSlot(2);

    await autosave.request('campfire');

    expect(written).toEqual([2]);
    expect(await save.read(2)).not.toBeNull();
  });

  it('does nothing when no world is running', async () => {
    const { written, failed, autosave } = harness(() => null);

    expect(await autosave.request('area')).toBeNull();
    expect(written).toEqual([]);
    expect(failed).toEqual([]);
  });

  it('reports a failed autosave instead of staying silent', async () => {
    const { failed, written, autosave } = harness(
      () => ({ ...save(), version: 7 }) as unknown as SaveData,
    );

    const summary = await autosave.request('area');

    expect(summary).toBeNull();
    expect(written).toEqual([]);
    expect(failed).toHaveLength(1);
    expect(failed[0]).toContain('version');
  });

  it('coalesces a burst of triggers into one follow-up write', async () => {
    const { written, autosave } = harness();

    // First request runs immediately; the rest arrive while it is in flight.
    const first = autosave.request('area');
    const second = autosave.request('campfire');
    const third = autosave.request('campfire');
    await Promise.all([first, second, third]);
    await autosave.request('campfire');

    // Two writes total: the first plus one coalesced follow-up.
    expect(written).toEqual([0, 0]);
  });

  it('subscribes to area:entered through the shared bus', async () => {
    const { bus, written, autosave } = harness();
    autosave.useSlot(1);

    bus.emit('area:entered', { areaId: 'area_cave', first: true });

    await Promise.resolve();
    await Promise.resolve();
    expect(written).toEqual([1]);
  });

  it('summarizes the autosave slot for the pause panel', async () => {
    const { autosave } = harness();
    await autosave.request('area');

    expect(await autosave.currentSummary()).toMatchObject({ slot: 0, level: 2 });
  });
});