import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus';
import type { GameEvents } from '../../src/core/Events';
import { GameClock } from '../../src/core/GameClock';
import { InputBuffer } from '../../src/input/InputBuffer';
import { inMemoryStore, type KeyValueStore } from '../../src/save/KeyValueStore';
import { LocalSaveRepository, SAVE_SLOT_COUNT, SaveSlotError } from '../../src/save/LocalSaveRepository';
import { SaveService } from '../../src/save/SaveService';
import { AutosaveService } from '../../src/save/AutosaveService';
import { applySaveToState, type RestoreTarget } from '../../src/save/applySave';
import { buildSaveData, type GameSnapshot } from '../../src/save/saveState';
import { loadContent } from '../../src/content/loadContent';
import { World } from '../../src/ecs/World';
import { createPlayer } from '../../src/entities/createPlayer';
import type { Health } from '../../src/ecs/components/Health';
import type { Transform } from '../../src/ecs/components/Transform';
import { Equipment } from '../../src/game/Equipment';
import { Bag } from '../../src/game/Bag';
import { FlagStore } from '../../src/game/FlagStore';
import { Journal } from '../../src/game/Journal';
import { QuestLog } from '../../src/game/QuestLog';

const content = loadContent();

/** A full save/load harness wired like the game: world state, repo, services. */
function harness(store: KeyValueStore = inMemoryStore()) {
  const bus = new EventBus<GameEvents>();
  const repository = new LocalSaveRepository(store);
  const saves = new SaveService({ repository, bus });
  const world = new World();
  const playerId = createPlayer(world, 0, 0);

  const target: RestoreTarget = {
    world,
    playerId,
    equipment: new Equipment(),
    bag: new Bag((itemId) => content.item(itemId).stackMax),
    flags: new FlagStore(),
    journal: new Journal(),
    questLog: new QuestLog(),
    clock: new GameClock({ startTimeMs: 21 * 60 * 60 * 1000, dayLengthMs: 24 * 60 * 60 * 1000 }),
    questDefsById: new Map(content.quests().map((def) => [def.id, def])),
    equipmentDefsById: new Map(content.equipmentList().map((def) => [def.id, def])),
    baseStats: { atk: 10, def: 5 },
    inputBuffer: new InputBuffer(),
    clearAttacks: () => {},
  };

  target.bag.add('item_strange_meat', 4);
  target.flags.set('guild_open');
  target.flags.set('cave_found');
  const note = content.notes()[0]!;
  target.journal.collect(note, target.flags);

  const snapshot = (overrides: Partial<GameSnapshot> = {}): GameSnapshot => ({
    areaId: 'area_guild',
    x: 64,
    y: 96,
    hp: 55,
    stamina: 80,
    level: 2,
    xp: 30,
    weaponId: null,
    armorId: null,
    bagSlots: target.bag.slots,
    journal: target.journal.collectedIds(),
    flags: target.flags.snapshot(),
    quests: [],
    openedChests: [],
    defeatedBosses: [],
    takenPickups: [],
    litCampfires: [],
    day: 2,
    timeOfDayMs: 21 * 60 * 60 * 1000,
    playTimeSec: 900,
    ...overrides,
  });

  const saveNow = (overrides: Partial<GameSnapshot> = {}) =>
    buildSaveData(snapshot(overrides), { savedAt: '2026-12-08T21:30:00.000Z', build: '0.1.0' });

  return { bus, repository, saves, target, world, playerId, snapshot, saveNow };
}

describe('save/load vertical flow', () => {
  it('saves mid-progress and restores it into a live world', async () => {
    const state = harness();
    await state.saves.write(0, state.saveNow());

    const loaded = await state.saves.load(0);
    expect(loaded).not.toBeNull();

    applySaveToState(state.target, loaded!, 5000);

    expect(state.target.bag.slots[0]).toEqual({ itemId: 'item_strange_meat', qty: 4 });
    expect(state.target.flags.has('guild_open')).toBe(true);
    expect(state.target.journal.count).toBe(1);
    expect(state.target.clock.day).toBe(2);
    expect(state.world.get<Health>(state.playerId, 'health')?.hp).toBe(55);
  });

  it('carries progress across an area change and keeps the newest save', async () => {
    const state = harness();
    const autosave = new AutosaveService({
      save: state.saves,
      bus: state.bus,
      buildSave: () => state.saveNow({ areaId: 'area_cave', x: 128, y: 160 }),
    });
    autosave.useSlot(1);

    // Entering an area autosaves (`area:entered` is what the world emits).
    state.bus.emit('area:entered', { areaId: 'area_cave', first: true });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const summaries = await state.saves.list();
    expect(summaries[1]).toMatchObject({ areaId: 'area_cave', day: 2 });
    const loaded = await state.saves.load(1);
    applySaveToState(state.target, loaded!, 0);
    expect(state.world.get<Transform>(state.playerId, 'transform')).toMatchObject({
      x: 128,
      y: 160,
    });
  });

  it('round-trips an export into another slot with the same state', async () => {
    const state = harness();
    await state.saves.write(0, state.saveNow());

    const exported = await state.saves.exportJson(0);
    const imported = await state.saves.importJson(2, exported!);

    expect(imported).not.toBeNull();
    expect(await state.repository.read(2)).toEqual(await state.repository.read(0));

    const before = state.target.bag.slots.slice();
    applySaveToState(state.target, imported!, 0);
    expect(state.target.bag.slots).toEqual(before);
  });

  it('surfaces a failing storage backend instead of pretending a save exists', async () => {
    const failing: KeyValueStore = {
      async get() {
        throw new Error('IndexedDB unavailable');
      },
      async set() {
        throw new Error('IndexedDB unavailable');
      },
      async remove() {},
    };
    const bus = new EventBus<GameEvents>();
    const saves = new SaveService({ repository: new LocalSaveRepository(failing), bus });
    const failures: string[] = [];
    bus.on('save:failed', (event) => failures.push(event.reason));

    expect(await saves.write(0, harness().saveNow())).toBeNull();
    expect(failures).toHaveLength(1);
    expect(await saves.read(0)).toBeNull();
  });

  it('keeps a corrupt slot from breaking the slot list', async () => {
    const store = inMemoryStore();
    await store.set('atp:save:1', '{not json');
    const state = harness(store);
    await state.saves.write(0, state.saveNow());

    const list = await state.saves.list();
    expect(list[0]).not.toBeNull();
    expect(list[1]).toBeNull();
    expect(list[2]).toBeNull();

    await expect(state.repository.read(1)).rejects.toThrow();
  });

  it('refuses out-of-range slots and export of an empty slot', async () => {
    const state = harness();
    const failures: string[] = [];
    state.bus.on('save:failed', (event) => failures.push(event.reason));

    // The service reports rather than throwing, so a bad slot never crashes a panel.
    expect(await state.saves.write(SAVE_SLOT_COUNT, state.saveNow())).toBeNull();
    expect(failures).toHaveLength(1);
    await expect(
      state.repository.write(SAVE_SLOT_COUNT, state.saveNow()),
    ).rejects.toBeInstanceOf(SaveSlotError);
    expect(await state.saves.exportJson(2)).toBeNull();
  });
});