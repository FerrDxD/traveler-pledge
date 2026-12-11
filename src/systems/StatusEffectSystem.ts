import {
  applyStatus,
  collectDueTicks,
  getSpeedMultiplier,
  pruneExpiredStatuses,
} from '../combat/StatusEffects';
import type { StatusEffectDef } from '../content/schema';
import type { EntityId } from '../ecs/Entity';
import type { Combatant } from '../ecs/components/Combatant';
import type { Health } from '../ecs/components/Health';
import { createStatusEffects, type StatusEffects } from '../ecs/components/StatusEffects';
import type { World } from '../ecs/World';

export interface StatusTickEvent {
  entityId: EntityId;
  defId: string;
  damage: number;
  killed: boolean;
}

/**
 * ECS-facing status effect system (ARCHITECT §11.8). Movement consumers read
 * `speedMultiplierFor`; DoT ticks are applied to health here, respecting
 * invulnerability windows. Attack timing is never altered by statuses in the
 * MVP (`affectsAttackTiming` stays data-only).
 */
export class StatusEffectSystem {
  constructor(private readonly defsById: ReadonlyMap<string, StatusEffectDef>) {}

  get statusesById(): ReadonlyMap<string, StatusEffectDef> {
    return this.defsById;
  }

  apply(
    world: World,
    entityId: EntityId,
    defId: string,
    nowMs: number,
    durationOverrideMs?: number,
  ): boolean {
    const def = this.defsById.get(defId);
    if (!def) throw new Error(`Unknown status effect "${defId}".`);
    let effects = world.get<StatusEffects>(entityId, 'statusEffects');
    if (!effects) {
      effects = createStatusEffects();
      world.add(entityId, 'statusEffects', effects);
    }
    return applyStatus(effects.active, def, nowMs, durationOverrideMs);
  }

  speedMultiplierFor(world: World, entityId: EntityId, nowMs: number): number {
    const effects = world.get<StatusEffects>(entityId, 'statusEffects');
    if (!effects) return 1;
    return getSpeedMultiplier(effects.active, this.defsById, nowMs);
  }

  update(world: World, nowMs: number): StatusTickEvent[] {
    const events: StatusTickEvent[] = [];
    for (const entity of world.query(['statusEffects'])) {
      const effects = entity.components.get('statusEffects') as StatusEffects;
      pruneExpiredStatuses(effects.active, nowMs);
      const ticks = collectDueTicks(effects.active, this.defsById, nowMs);
      if (ticks.length === 0) continue;
      const health = world.get<Health>(entity.id, 'health');
      if (!health) continue;
      const combatant = world.get<Combatant>(entity.id, 'combatant');
      const invulnerable = combatant !== undefined && nowMs < combatant.invulnerableUntilMs;
      for (const tick of ticks) {
        if (invulnerable) continue;
        health.hp = Math.max(0, health.hp - tick.damage);
        events.push({
          entityId: entity.id,
          defId: tick.defId,
          damage: tick.damage,
          killed: health.hp <= 0,
        });
      }
    }
    return events;
  }
}
