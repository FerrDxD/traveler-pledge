import { describe, expect, it } from 'vitest';
import {
  CURRENT_SAVE_VERSION,
  SaveValidationError,
  formatIssuePath,
  parseSaveData,
  safeParseSaveData,
  type SaveData,
} from '../../src/save/schema';

const validSave = (): SaveData => ({
  version: CURRENT_SAVE_VERSION,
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
  bag: [
    { itemId: 'item_strange_meat', qty: 5 },
    { itemId: 'item_strange_meat_cooked', qty: 2 },
    null,
  ],
  flags: { cave_found: true, guild_open: true, visited_cave: 2, last_speaker: 'Guildmaster' },
  quests: {
    quest_find_safe_place: { state: 'done', progress: [1] },
    quest_kill_slimes: { state: 'active', progress: [2] },
  },
  journal: { collected: ['note_cave_01'] },
  world: {
    openedChests: [],
    defeatedBosses: [],
    takenPickups: [],
    litCampfires: ['area_cave'],
  },
  time: { day: 1, minute: 780 },
});

describe('save schema', () => {
  it('accepts a complete version 1 save', () => {
    const parsed = parseSaveData(validSave());

    expect(parsed.player.areaId).toBe('area_cave');
    expect(parsed.bag).toHaveLength(3);
    expect(parsed.bag[2]).toBeNull();
    expect(parsed.equipment.armor).toBeNull();
    expect(parsed.quests.quest_kill_slimes).toEqual({ state: 'active', progress: [2] });
  });

  it('survives a JSON round trip', () => {
    const parsed = parseSaveData(JSON.parse(JSON.stringify(validSave())));
    expect(parsed).toEqual(validSave());
  });

  it('rejects a save from a newer or unknown version', () => {
    expect(() => parseSaveData({ ...validSave(), version: 2 })).toThrow(SaveValidationError);
    expect(() => parseSaveData({ ...validSave(), version: '1' })).toThrow(SaveValidationError);
    expect(() => parseSaveData({ ...removeKey(validSave(), 'version') })).toThrow(
      SaveValidationError,
    );
  });

  it('rejects unknown fields so a typo cannot be silently ignored', () => {
    expect(() => parseSaveData({ ...validSave(), hp: 70 })).toThrow(SaveValidationError);
    expect(() =>
      parseSaveData({ ...validSave(), player: { ...validSave().player, extra: 1 } }),
    ).toThrow(SaveValidationError);
  });

  it('requires exactly three bag slots and positive stack quantities', () => {
    expect(() =>
      parseSaveData({ ...validSave(), bag: [null, null] }),
    ).toThrow(SaveValidationError);
    expect(() =>
      parseSaveData({ ...validSave(), bag: [null, null, null, null] }),
    ).toThrow(SaveValidationError);
    expect(() =>
      parseSaveData({
        ...validSave(),
        bag: [{ itemId: 'item_strange_meat', qty: 0 }, null, null],
      }),
    ).toThrow(SaveValidationError);
    expect(() =>
      parseSaveData({
        ...validSave(),
        bag: [{ itemId: 'item_strange_meat', qty: 1.5 }, null, null],
      }),
    ).toThrow(SaveValidationError);
    expect(() =>
      parseSaveData({ ...validSave(), bag: [{ itemId: '', qty: 1 }, null, null] }),
    ).toThrow(SaveValidationError);
  });

  it('rejects vitals, level, and time values outside their ranges', () => {
    expect(() => parseSaveData({ ...validSave(), player: { ...validSave().player, hp: -1 } })).toThrow(
      SaveValidationError,
    );
    expect(() =>
      parseSaveData({ ...validSave(), player: { ...validSave().player, level: 0 } }),
    ).toThrow(SaveValidationError);
    expect(() =>
      parseSaveData({ ...validSave(), player: { ...validSave().player, xp: -1 } }),
    ).toThrow(SaveValidationError);
    expect(() => parseSaveData({ ...validSave(), time: { day: 0, minute: 0 } })).toThrow(
      SaveValidationError,
    );
    expect(() => parseSaveData({ ...validSave(), time: { day: 1, minute: 1440 } })).toThrow(
      SaveValidationError,
    );
  });

  it('accepts boolean, number, and string flag values only', () => {
    expect(() =>
      parseSaveData({ ...validSave(), flags: { cave_found: null } }),
    ).toThrow(SaveValidationError);
    expect(() => parseSaveData({ ...validSave(), flags: { cave_found: {} } })).toThrow(
      SaveValidationError,
    );
    expect(parseSaveData({ ...validSave(), flags: {} }).flags).toEqual({});
  });

  it('rejects unknown quest states and negative objective progress', () => {
    expect(() =>
      parseSaveData({ ...validSave(), quests: { q: { state: 'locked', progress: [] } } }),
    ).toThrow(SaveValidationError);
    expect(() =>
      parseSaveData({ ...validSave(), quests: { q: { state: 'active', progress: [-1] } } }),
    ).toThrow(SaveValidationError);
  });

  it('rejects non-JSON payloads', () => {
    expect(() => parseSaveData('not an object')).toThrow(SaveValidationError);
    expect(() => parseSaveData(null)).toThrow(SaveValidationError);
    expect(() => parseSaveData(undefined)).toThrow(SaveValidationError);
  });

  it('reports the offending path on the thrown error', () => {
    let caught: unknown;
    try {
      parseSaveData({
        ...validSave(),
        bag: [{ itemId: 'item_strange_meat', qty: 0 }, null, null],
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(SaveValidationError);
    expect((caught as SaveValidationError).path).toBe('bag.0.qty');
    expect((caught as Error).message).toContain('bag.0.qty');
  });

  it('exposes a non-throwing variant and formats issue paths', () => {
    expect(safeParseSaveData(validSave()).ok).toBe(true);
    const failed = safeParseSaveData({ ...validSave(), version: 7 });
    expect(failed.ok).toBe(false);
    if (!failed.ok) expect(failed.error.path).toBe('version');
    expect(formatIssuePath(['bag', 0, 'qty'])).toBe('bag.0.qty');
    expect(formatIssuePath([])).toBe('');
  });

  it('rejects empty ids for journal and world lists', () => {
    expect(() =>
      parseSaveData({ ...validSave(), journal: { collected: [''] } }),
    ).toThrow(SaveValidationError);
    expect(() =>
      parseSaveData({
        ...validSave(),
        world: { ...validSave().world, litCampfires: [''] },
      }),
    ).toThrow(SaveValidationError);
  });
});

function removeKey<T extends object, K extends keyof T>(value: T, key: K): Omit<T, K> {
  const copy = { ...value };
  delete copy[key];
  return copy;
}