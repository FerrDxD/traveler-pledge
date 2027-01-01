// Menerapkan SaveData ke state domain dan mereset state sementara (cooldown, status, serangan).
import type { AttackInstance } from '@/combat/AttackInstance';
import type { ActiveStatus } from '@/combat/StatusEffects';
import type { BufferedPress } from '@/input/InputBuffer';
import type { GameClock } from '@/core/GameClock';
import type { Bag } from '@/game/Bag';
import type { Equipment } from '@/game/Equipment';
import type { FlagStore } from '@/game/FlagStore';
import type { Journal } from '@/game/Journal';
import type { PlayerState } from '@/game/PlayerState';
import type { SkillProgression } from '@/game/skills/SkillProgression';
import type { QuestLog } from '@/game/QuestLog';
import type { SaveData } from './schema';

export interface RuntimeTransient {
  dashReadyAtMs: number;
  perfectDodgeReadyAtMs: number;
  lastPerfectDodgeAtMs: number;
  lastParryAtMs: number;
  iframesUntilMs: number;
  hurtUntilMs: number;
  actionLockUntilMs: number;
  staminaRegenDelayUntilMs: number;
  statuses: ActiveStatus[];
  attacks: AttackInstance[];
  bufferedPresses: BufferedPress[];
}

export function createTransient(): RuntimeTransient {
  return {
    dashReadyAtMs: 0,
    perfectDodgeReadyAtMs: 0,
    lastPerfectDodgeAtMs: -99999,
    lastParryAtMs: -99999,
    iframesUntilMs: 0,
    hurtUntilMs: 0,
    actionLockUntilMs: 0,
    staminaRegenDelayUntilMs: 0,
    statuses: [],
    attacks: [],
    bufferedPresses: [],
  };
}

/** Reset semua state sementara saat load. */
export function resetTransient(t: RuntimeTransient): void {
  t.dashReadyAtMs = 0;
  t.perfectDodgeReadyAtMs = 0;
  t.lastPerfectDodgeAtMs = -99999;
  t.lastParryAtMs = -99999;
  t.iframesUntilMs = 0;
  t.hurtUntilMs = 0;
  t.actionLockUntilMs = 0;
  t.staminaRegenDelayUntilMs = 0;
  t.statuses.length = 0;
  t.attacks.length = 0;
  t.bufferedPresses.length = 0;
}

export interface WorldProgress {
  openedChests: string[];
  defeatedBosses: string[];
  takenPickups: string[];
  litCampfires: string[];
}

export function createWorldProgress(): WorldProgress {
  return { openedChests: [], defeatedBosses: [], takenPickups: [], litCampfires: [] };
}

export interface SaveContext {
  player: PlayerState;
  bag: Bag;
  dimensionalStorage: ({ itemId: string; qty: number } | null)[];
  equipment: Equipment;
  flags: FlagStore;
  questLog: QuestLog;
  journal: Journal;
  clock: GameClock;
  world: WorldProgress;
  skills: SkillProgression;
  transient: RuntimeTransient;
}

export function applySave(data: SaveData, ctx: SaveContext): void {
  const { player, equipment, bag, dimensionalStorage, flags, questLog, journal, clock, world, skills, transient } = ctx;
  player.areaId = data.player.areaId;
  player.x = data.player.x;
  player.y = data.player.y;
  player.level = data.player.level;
  player.xp = data.player.xp;
  player.hp = Math.min(data.player.hp, player.maxHp());
  player.stamina = Math.min(data.player.stamina, player.maxStamina());
  equipment.weapon = data.equipment.weapon;
  equipment.armor = data.equipment.armor;
  bag.load(data.bag);
  for (let i = 0; i < 12; i++) {
    const s = data.dimensionalStorage[i];
    dimensionalStorage[i] = s ? { itemId: s.itemId, qty: s.qty } : null;
  }
  flags.load(data.flags);
  questLog.load(data.quests);
  journal.load(data.journal.collected);
  world.openedChests = [...data.world.openedChests];
  world.defeatedBosses = [...data.world.defeatedBosses];
  world.takenPickups = [...data.world.takenPickups];
  world.litCampfires = [...data.world.litCampfires];
  skills.load(data.skills);
  clock.load(data.time);
  resetTransient(transient);
}
