import { describe, expect, it } from 'vitest';
import {
  LocalSaveRepository,
  SAVE_SLOT_COUNT,
  SaveSlotError,
  saveSlotKey,
} from '../../src/save/LocalSaveRepository';
import { inMemoryStore } from '../../src/save/KeyValueStore';
import { parseSaveData, type SaveData } from '../../src/save/schema';

const save = (overrides: Partial<SaveData> = {}): SaveData =>
  parseSaveData({
    version: 1,
    meta: { savedAt: '2026-12-08T10:00:00.000Z', playTimeSec: 1320, build: '0.1.0' },
    player: {
      areaId: 'area_cave',
      x: 160,
      y: 96,
      hp: 70,
      stamina: 100,
      level: 3,
      xp: 40,
    },
    equipment: { weapon: 'equip_iron_sword', armor: null },
    bag: [{ itemId: 'item_strange_meat', qty: 5 }, null, null],
    flags: { cave_found: true },
    quests: { quest_find_safe_place: { state: 'done', progress: [1] } },
    journal: { collected: ['note_cave_01'] },
    world: {
      openedChests: [],
      defeatedBosses: [],
      takenPickups: [],
      litCampfires: ['area_cave'],
    },
    time: { day: 1, minute: 780 },
    ...overrides,
  });

const newRepository = () => new LocalSaveRepository(inMemoryStore());

describe('LocalSaveRepository', () => {
  it('keeps saves in the atp:save slot key space', async () => {
    const store = inMemoryStore();
    const repository = new LocalSaveRepository(store);
    await repository.write(1, save());

    expect(saveSlotKey(1)).toBe('atp:save:1');
    expect(await store.get('atp:save:1')).not.toBeNull();
    // `atp:settings` never lives inside a save slot.
    expect(SAVE_SLOT_COUNT).toBe(3);
  });

  it('round-trips a save through the repository', async () => {
    const repository = newRepository();
    await repository.write(2, save());

    const loaded = await repository.read(2);
    expect(loaded).toEqual(save());
    expect(await repository.read(0)).toBeNull();
  });

  it('summarizes every slot, empty ones as null', async () => {
    const repository = newRepository();
    expect(await repository.list()).toEqual([null, null, null]);

    await repository.write(0, save());
    await repository.write(2, save({ player: { ...save().player, level: 5 } }));

    const list = await repository.list();
    expect(list).toHaveLength(3);
    expect(list[0]).toMatchObject({ slot: 0, areaId: 'area_cave', level: 3 });
    expect(list[1]).toBeNull();
    expect(list[2]).toMatchObject({ slot: 2, level: 5 });
  });

  it('refuses an out-of-range slot instead of writing a stray key', async () => {
    const repository = newRepository();
    await expect(repository.write(3, save())).rejects.toBeInstanceOf(SaveSlotError);
    await expect(repository.read(-1)).rejects.toBeInstanceOf(SaveSlotError);
    expect((await repository.list()).every((entry) => entry === null)).toBe(true);
  });

  it('validates before writing so an invalid payload never becomes a save', async () => {
    const repository = newRepository();
    const futureVersion = { ...save(), version: 2 } as unknown as SaveData;
    await expect(repository.write(0, futureVersion)).rejects.toThrow();
    expect(await repository.read(0)).toBeNull();
  });

  it('deletes a slot', async () => {
    const repository = newRepository();
    await repository.write(1, save());
    await repository.delete(1);
    expect(await repository.read(1)).toBeNull();
  });

  it('exports pretty JSON that re-imports into the same state', async () => {
    const repository = newRepository();
    const original = save();
    await repository.write(1, original);

    const exported = await repository.exportJson(1);
    expect(exported).toBe(JSON.stringify(original, null, 2));

    await repository.delete(1);
    const imported = await repository.importJson(0, exported);
    expect(imported).toEqual(original);
    expect(await repository.read(0)).toEqual(original);
  });

  it('rejects broken import text without touching the target slot', async () => {
    const repository = newRepository();
    const original = save();
    await repository.write(0, original);

    await expect(repository.importJson(0, '{not json')).rejects.toBeInstanceOf(SaveSlotError);
    await expect(repository.importJson(0, JSON.stringify({ version: 9 }))).rejects.toBeInstanceOf(
      SaveSlotError,
    );
    expect(await repository.read(0)).toEqual(original);
  });

  it('surfaces a corrupt stored save as a read error, not as progress', async () => {
    const store = inMemoryStore();
    await store.set('atp:save:1', '{not json');
    const repository = new LocalSaveRepository(store);

    await expect(repository.read(1)).rejects.toThrow();
    expect(await repository.readSummary(1)).toBeNull();
  });
});