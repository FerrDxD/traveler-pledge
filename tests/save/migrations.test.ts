import { describe, expect, it } from 'vitest';
import { inMemoryStore } from '../../src/save/KeyValueStore';
import { LocalSaveRepository, saveSlotKey } from '../../src/save/LocalSaveRepository';
import {
  createMigrator,
  migratePayload,
  migrateRaw,
  migrateRawSafe,
  migrations,
  SaveVersionError,
} from '../../src/save/migrations';
import { SaveValidationError } from '../../src/save/schema';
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

const withoutKey = (data: SaveData, key: string): Record<string, unknown> => {
  const copy: Record<string, unknown> = { ...data };
  delete copy[key];
  return copy;
};

describe('version migrations', () => {
  it('ships no migration yet, so the chain is explicit rather than assumed', () => {
    expect(Object.keys(migrations)).toEqual([]);
  });

  it('passes a current-version payload through untouched', () => {
    expect(migrateRaw(JSON.parse(JSON.stringify(save())))).toEqual(save());
  });

  it('rejects a save from a newer version instead of reinterpreting it', () => {
    const result = migrateRawSafe({ ...save(), version: 2 });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(SaveVersionError);
      expect((result.error as SaveVersionError).foundVersion).toBe(2);
      expect((result.error as SaveVersionError).supportedVersion).toBe(1);
    }
    expect(() => migrateRaw({ ...save(), version: 2 })).toThrow(SaveVersionError);
  });

  it('rejects a payload with no usable version', () => {
    expect(() => migrateRaw({ player: {} })).toThrow(SaveValidationError);
    expect(() => migrateRaw({ version: '1' })).toThrow(SaveValidationError);
    expect(() => migrateRaw({ version: 0 })).toThrow(SaveValidationError);
    expect(() => migrateRaw({ version: 1.5 })).toThrow(SaveValidationError);
  });

  it('walks a chain one hop at a time toward a future version', () => {
    const table = {
      1: (old: Record<string, unknown>) => ({ ...old, journal: { collected: [] } }),
      2: (old: Record<string, unknown>) => ({
        ...old,
        meta: { ...(old.meta as object), build: '0.2.0' },
      }),
    };

    const upgraded = migratePayload(table, 3, save());

    expect(upgraded.version).toBe(3);
    expect(upgraded.journal).toEqual({ collected: [] });
    expect(upgraded.meta).toMatchObject({ build: '0.2.0' });
    // A payload landing on a version this build cannot read fails loudly
    // instead of being accepted as valid data.
    expect(() => createMigrator(table, 3)(save())).toThrow(SaveValidationError);
  });

  it('fails loudly when a needed hop is missing', () => {
    const partial = {
      1: (old: Record<string, unknown>) => ({ ...old, journal: { collected: [] } }),
    };
    expect(() => migratePayload(partial, 3, save())).toThrow(SaveVersionError);
    expect(() => migratePayload(partial, 3, save())).toThrow(
      /No migration from version 2 to 3/,
    );
  });
});

describe('repository with migrations', () => {
  it('applies its migrator before validating a stored payload', async () => {
    const store = inMemoryStore();
    // A payload the current schema cannot read yet; the repository is given a
    // repair migrator, which is exactly how a future 1 -> 2 hop will land.
    await store.set(saveSlotKey(1), JSON.stringify(withoutKey(save(), 'world')));

    const repository = new LocalSaveRepository(store, {
      migrator: (raw) =>
        parseSaveData({
          ...(raw as Record<string, unknown>),
          world: { openedChests: [], defeatedBosses: [], takenPickups: [], litCampfires: [] },
        }),
    });

    const loaded = await repository.read(1);
    expect(loaded?.world.takenPickups).toEqual([]);
    expect(await repository.readSummary(1)).toMatchObject({ slot: 1, level: 2 });
  });

  it('rejects a stored payload the shipped chain cannot read', async () => {
    const store = inMemoryStore();
    await store.set(saveSlotKey(0), JSON.stringify(withoutKey(save(), 'world')));

    const repository = new LocalSaveRepository(store);

    await expect(repository.read(0)).rejects.toThrow(SaveValidationError);
    expect(await repository.readSummary(0)).toBeNull();
  });

  it('refuses a newer stored payload entirely', async () => {
    const store = inMemoryStore();
    await store.set(saveSlotKey(0), JSON.stringify({ ...save(), version: 4 }));
    const repository = new LocalSaveRepository(store);

    await expect(repository.read(0)).rejects.toThrow(SaveVersionError);
    expect(await repository.readSummary(0)).toBeNull();
  });

  it('never overwrites an existing save with a failed import', async () => {
    const store = inMemoryStore();
    const repository = new LocalSaveRepository(store);
    const good = save();
    await repository.write(1, good);

    const attempts = [
      '{not json',
      JSON.stringify({ ...good, bag: [null, null] }),
      JSON.stringify({ ...good, version: 99 }),
    ];
    for (const attempt of attempts) {
      await expect(repository.importJson(1, attempt)).rejects.toThrow();
    }

    expect(JSON.parse((await store.get(saveSlotKey(1))) ?? '{}')).toEqual(good);
  });

  it('does not create a slot when an import fails', async () => {
    const store = inMemoryStore();
    const repository = new LocalSaveRepository(store);
    await expect(repository.importJson(2, 'nope')).rejects.toThrow();
    expect(await store.get(saveSlotKey(2))).toBeNull();
  });
});