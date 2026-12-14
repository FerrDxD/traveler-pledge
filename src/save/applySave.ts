import type { EquipmentDef, QuestDef } from '../content/schema';
import type { GameClock } from '../core/GameClock';
import type { Health } from '../ecs/components/Health';
import type { Stamina } from '../ecs/components/Stamina';
import type { PlayerControl } from '../ecs/components/PlayerControl';
import type { Progression } from '../ecs/components/Progression';
import type { StatusEffects } from '../ecs/components/StatusEffects';
import type { Transform } from '../ecs/components/Transform';
import type { Equipment, PlayerBaseStats } from '../game/Equipment';
import { syncPlayerCombatant } from '../game/Equipment';
import type { Bag } from '../game/Bag';
import type { FlagStore } from '../game/FlagStore';
import type { Journal } from '../game/Journal';
import type { QuestLog } from '../game/QuestLog';
import type { World } from '../ecs/World';
import type { EntityId } from '../ecs/Entity';
import { readSaveProgress, restoreFlags, restoreJournal, restoreQuestLog } from './saveState';
import {
  resetInputBuffer,
  resetPlayerTransientState,
  resetStatusEffects,
} from './resetTransient';
import type { InputBuffer } from '../input/InputBuffer';
import type { SaveData } from './schema';

/** Live state a save is applied onto. Domain objects only, no PixiJS. */
export interface RestoreTarget {
  world: World;
  playerId: EntityId;
  equipment: Equipment;
  bag: Bag;
  flags: FlagStore;
  journal: Journal;
  questLog: QuestLog;
  clock: GameClock;
  questDefsById: ReadonlyMap<string, QuestDef>;
  equipmentDefsById: ReadonlyMap<string, EquipmentDef>;
  baseStats: PlayerBaseStats;
  inputBuffer?: InputBuffer;
  /** Cleared after the state is applied so in-flight attacks do not survive. */
  clearAttacks: () => void;
}

/**
 * Applies a loaded save to live state (M7.7): player vitals, progression,
 * equipment (and the combatant stats they imply), bag, flags, journal, quests,
 * clock, and position. Everything transient is reset afterwards, because
 * cooldowns, statuses, in-flight attacks, and buffered presses are never saved
 * (ARCHITECT §14.1).
 */
export function applySaveToState(target: RestoreTarget, data: SaveData, nowMs: number): void {
  const progress = readSaveProgress(data);
  // Components are read here, not captured by the caller, so a save is applied
  // to the state that exists at apply time.
  const health = target.world.get<Health>(target.playerId, 'health');
  const stamina = target.world.get<Stamina>(target.playerId, 'stamina');
  const progression = target.world.get<Progression>(target.playerId, 'progression');
  const control = target.world.get<PlayerControl>(target.playerId, 'playerControl');
  const transform = target.world.get<Transform>(target.playerId, 'transform');
  const statusEffects = target.world.get<StatusEffects>(target.playerId, 'statusEffects');

  if (health) health.hp = Math.min(health.maxHp, progress.hp);
  if (stamina) stamina.value = Math.min(stamina.max, progress.stamina);
  if (progression) {
    progression.level = progress.level;
    progression.xp = progress.xp;
  }
  if (transform) {
    transform.x = progress.x;
    transform.y = progress.y;
  }

  for (const slotId of [progress.weaponId, progress.armorId]) {
    if (!slotId) continue;
    const def = target.equipmentDefsById.get(slotId);
    if (def) target.equipment.equip(def);
  }
  syncPlayerCombatant(
    target.world,
    target.playerId,
    target.equipment,
    target.equipmentDefsById,
    target.baseStats,
  );

  target.bag.replaceSlots(progress.bagSlots);
  restoreFlags(target.flags, data.flags);
  restoreJournal(target.journal, progress.journal);
  restoreQuestLog(target.questLog, target.questDefsById, progress.quests);
  target.clock.restore({ day: progress.day, timeOfDayMs: progress.timeOfDayMs });

  if (control) resetPlayerTransientState(control, nowMs);
  resetStatusEffects(statusEffects);
  resetInputBuffer(target.inputBuffer);
  target.clearAttacks();
}