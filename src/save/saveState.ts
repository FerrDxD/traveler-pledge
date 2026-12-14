import type { NoteDef, QuestDef } from '../content/schema';
import type { BagSlot } from '../game/Bag';
import type { Journal } from '../game/Journal';
import type { FlagStore } from '../game/FlagStore';
import type { QuestLog } from '../game/QuestLog';
import { parseSaveData, type BagSlotSave, type QuestProgressSave, type SaveData } from './schema';

export interface SaveMeta {
  savedAt: string;
  build: string;
}

/**
 * Everything a save needs, read from live game state. The game owns the data;
 * this module only maps shapes, so it stays PixiJS-free and testable.
 */
export interface GameSnapshot {
  areaId: string;
  x: number;
  y: number;
  hp: number;
  stamina: number;
  level: number;
  xp: number;
  weaponId: string | null;
  armorId: string | null;
  bagSlots: readonly BagSlot[];
  /** Collected note ids, in collection order. */
  journal: readonly string[];
  flags: readonly string[];
  quests: readonly QuestSnapshot[];
  openedChests: readonly string[];
  defeatedBosses: readonly string[];
  takenPickups: readonly string[];
  litCampfires: readonly string[];
  day: number;
  timeOfDayMs: number;
  playTimeSec: number;
}

export interface QuestSnapshot {
  defId: string;
  completed: boolean;
  /** Objective counters in definition order. */
  progress: readonly number[];
}

function toBagSlotSave(slot: BagSlot): BagSlotSave | null {
  if (!slot) return null;
  return { itemId: slot.itemId, qty: slot.qty };
}

function toFlagsRecord(flags: readonly string[]): Record<string, boolean> {
  const record: Record<string, boolean> = {};
  for (const flag of flags) if (flag) record[flag] = true;
  return record;
}

function toQuestProgress(quests: readonly QuestSnapshot[]): Record<string, QuestProgressSave> {
  const record: Record<string, QuestProgressSave> = {};
  for (const quest of quests) {
    record[quest.defId] = {
      state: quest.completed ? 'done' : 'active',
      progress: quest.progress.map((value) => Math.max(0, Math.round(value))),
    };
  }
  return record;
}

/** Builds a validated `SaveData` from live state. Throws on unusable input. */
export function buildSaveData(snapshot: GameSnapshot, meta: SaveMeta): SaveData {
  const slots = snapshot.bagSlots.slice(0, 3).map(toBagSlotSave);
  while (slots.length < 3) slots.push(null);
  const minute = Math.max(0, Math.min(1439, Math.round(snapshot.timeOfDayMs / 60000)));

  return parseSaveData({
    version: 1,
    meta: {
      savedAt: meta.savedAt,
      playTimeSec: Math.max(0, Math.round(snapshot.playTimeSec)),
      build: meta.build,
    },
    player: {
      areaId: snapshot.areaId,
      x: Math.round(snapshot.x),
      y: Math.round(snapshot.y),
      hp: Math.max(0, Math.round(snapshot.hp)),
      stamina: Math.max(0, Math.round(snapshot.stamina)),
      level: Math.max(1, Math.round(snapshot.level)),
      xp: Math.max(0, Math.round(snapshot.xp)),
    },
    equipment: { weapon: snapshot.weaponId, armor: snapshot.armorId },
    bag: slots,
    flags: toFlagsRecord(snapshot.flags),
    quests: toQuestProgress(snapshot.quests),
    journal: { collected: [...snapshot.journal] },
    world: {
      openedChests: [...snapshot.openedChests],
      defeatedBosses: [...snapshot.defeatedBosses],
      takenPickups: [...snapshot.takenPickups],
      litCampfires: [...snapshot.litCampfires],
    },
    time: { day: Math.max(1, Math.round(snapshot.day)), minute },
  });
}

/** Reads a snapshot back out of a save, for callers that drive restore. */
export interface RestoredProgress {
  level: number;
  xp: number;
  hp: number;
  stamina: number;
  weaponId: string | null;
  armorId: string | null;
  bagSlots: (BagSlotSave | null)[];
  flags: string[];
  journal: string[];
  quests: Record<string, QuestProgressSave>;
  world: SaveData['world'];
  areaId: string;
  x: number;
  y: number;
  day: number;
  timeOfDayMs: number;
  playTimeSec: number;
}

export function readSaveProgress(data: SaveData): RestoredProgress {
  return {
    level: data.player.level,
    xp: data.player.xp,
    hp: data.player.hp,
    stamina: data.player.stamina,
    weaponId: data.equipment.weapon,
    armorId: data.equipment.armor,
    bagSlots: data.bag,
    // Only flags that were set count as set; `false` means "off".
    flags: Object.entries(data.flags)
      .filter(([, value]) => value !== false)
      .map(([flag]) => flag),
    journal: data.journal.collected,
    quests: data.quests,
    world: data.world,
    areaId: data.player.areaId,
    x: data.player.x,
    y: data.player.y,
    day: data.time.day,
    timeOfDayMs: data.time.minute * 60000,
    playTimeSec: data.meta.playTimeSec,
  };
}

/** Re-seeds a quest log from a save; unknown quest ids are ignored. */
export function restoreQuestLog(
  log: QuestLog,
  defsById: ReadonlyMap<string, QuestDef>,
  quests: Record<string, QuestProgressSave>,
): void {
  for (const [questId, progress] of Object.entries(quests)) {
    const def = defsById.get(questId);
    if (!def) continue;
    log.accept(def);
    const entry = log.entry(questId);
    if (!entry) continue;
    entry.objectives.forEach((objective, index) => {
      const saved = progress.progress[index] ?? 0;
      objective.progress = Math.min(objective.requiredCount, Math.max(0, saved));
      objective.completed = objective.progress >= objective.requiredCount;
    });
    entry.completed =
      progress.state === 'done' ||
      entry.objectives.every((objective) => objective.completed);
  }
}

/** Restores collected notes. */
export function restoreJournal(journal: Journal, noteIds: readonly string[]): void {
  journal.restore(noteIds);
}

/** Restores flags, dropping entries whose stored value is `false`. */
export function restoreFlags(flags: FlagStore, saved: Record<string, boolean | number | string>): void {
  flags.restore(Object.entries(saved).filter(([, value]) => value !== false).map(([flag]) => flag));
}

/** True when the note id is a known note, used to filter restored ids. */
export function knownNoteIds(notes: readonly NoteDef[]): ReadonlySet<string> {
  return new Set(notes.map((note) => note.id));
}