import { describe, expect, it } from 'vitest';
import { Bag } from '../../src/game/Bag';
import { FlagStore } from '../../src/game/FlagStore';
import { Journal } from '../../src/game/Journal';
import { QuestLog } from '../../src/game/QuestLog';
import { loadContent } from '../../src/content/loadContent';
import {
  buildSaveData,
  readSaveProgress,
  restoreFlags,
  restoreJournal,
  restoreQuestLog,
  type GameSnapshot,
} from '../../src/save/saveState';
import type { SaveData } from '../../src/save/schema';

const content = loadContent();
const meta = { savedAt: '2026-12-08T10:00:00.000Z', build: '0.1.0' };

function bag(): Bag {
  const bag = new Bag((itemId) => content.item(itemId).stackMax);
  bag.add('item_strange_meat', 5);
  bag.add('item_cooked_meat', 2);
  return bag;
}

function snapshot(overrides: Partial<GameSnapshot> = {}): GameSnapshot {
  return {
    areaId: 'area_cave',
    x: 160,
    y: 96.4,
    hp: 61.6,
    stamina: 100,
    level: 3,
    xp: 40,
    weaponId: 'equip_iron_sword',
    armorId: null,
    bagSlots: bag().slots,
    journal: ['note_cave_01'],
    flags: ['cave_found', 'quest_started'],
    quests: [{ defId: 'quest_first_hunt', completed: false, progress: [2] }],
    openedChests: [],
    defeatedBosses: [],
    takenPickups: [],
    litCampfires: ['area_cave'],
    day: 2,
    timeOfDayMs: 21 * 60 * 60 * 1000,
    playTimeSec: 1320.4,
    ...overrides,
  };
}

describe('buildSaveData', () => {
  it('maps live state onto validated save data', () => {
    const data = buildSaveData(snapshot(), meta);

    expect(data.version).toBe(1);
    expect(data.player).toMatchObject({ areaId: 'area_cave', x: 160, y: 96, hp: 62, level: 3 });
    expect(data.bag).toEqual([
      { itemId: 'item_strange_meat', qty: 5 },
      { itemId: 'item_cooked_meat', qty: 2 },
      null,
    ]);
    expect(data.flags).toEqual({ cave_found: true, quest_started: true });
    expect(data.quests).toEqual({ quest_first_hunt: { state: 'active', progress: [2] } });
    expect(data.journal.collected).toEqual(['note_cave_01']);
    expect(data.world.litCampfires).toEqual(['area_cave']);
    expect(data.time).toEqual({ day: 2, minute: 1260 });
    expect(data.meta.playTimeSec).toBe(1320);
  });

  it('always writes exactly three bag slots', () => {
    const data = buildSaveData(snapshot({ bagSlots: [] }), meta);
    expect(data.bag).toEqual([null, null, null]);

    const full = buildSaveData(snapshot({ bagSlots: [null, null, null, null] }), meta);
    expect(full.bag).toHaveLength(3);
  });

  it('clamps unplayable values instead of writing an invalid save', () => {
    const data = buildSaveData(
      snapshot({ hp: -5, level: 0, timeOfDayMs: 99 * 60 * 60 * 1000, day: 0 }),
      meta,
    );
    expect(data.player.hp).toBe(0);
    expect(data.player.level).toBe(1);
    expect(data.time).toEqual({ day: 1, minute: 1439 });
  });
});

describe('readSaveProgress', () => {
  it('round-trips through save and restore shapes', () => {
    const data: SaveData = buildSaveData(snapshot(), meta);
    const progress = readSaveProgress(data);

    expect(progress.flags).toEqual(['cave_found', 'quest_started']);
    expect(progress.journal).toEqual(['note_cave_01']);
    expect(progress.timeOfDayMs).toBe(21 * 60 * 60 * 1000);
    expect(progress.bagSlots[0]).toEqual({ itemId: 'item_strange_meat', qty: 5 });
  });

  it('drops flags stored as false', () => {
    const data = buildSaveData(snapshot({ flags: ['cave_found'] }), meta);
    data.flags.quest_started = false;
    expect(readSaveProgress(data).flags).toEqual(['cave_found']);
  });
});

describe('restoring live state from a save', () => {
  const data = buildSaveData(snapshot(), meta);

  it('restores flags, ignoring off values', () => {
    const flags = new FlagStore();
    restoreFlags(flags, { cave_found: true, guild_open: false, visited: 2, name: 'x' });
    expect(flags.has('cave_found')).toBe(true);
    expect(flags.has('guild_open')).toBe(false);
    expect(flags.has('visited')).toBe(true);
    expect(flags.snapshot()).toContain('name');
  });

  it('restores the journal in saved order', () => {
    const journal = new Journal();
    restoreJournal(journal, data.journal.collected);
    expect(journal.has('note_cave_01')).toBe(true);
    expect(journal.count).toBe(1);
  });

  it('restores quest progress from saved objective counters', () => {
    const log = new QuestLog();
    const defs = new Map(content.quests().map((def) => [def.id, def]));
    restoreQuestLog(log, defs, data.quests);

    const entry = log.entry('quest_first_hunt');
    expect(entry?.objectives[0]?.progress).toBe(2);
    expect(entry?.completed).toBe(false);
  });

  it('marks completed quests and clamps impossible counters', () => {
    const log = new QuestLog();
    const defs = new Map(content.quests().map((def) => [def.id, def]));
    restoreQuestLog(log, defs, {
      quest_first_hunt: { state: 'done', progress: [99] },
      quest_does_not_exist: { state: 'active', progress: [1] },
    });

    const entry = log.entry('quest_first_hunt');
    expect(entry?.completed).toBe(true);
    expect(entry?.objectives[0]?.progress).toBe(entry?.objectives[0]?.requiredCount);
    expect(log.entry('quest_does_not_exist')).toBeUndefined();
  });
});