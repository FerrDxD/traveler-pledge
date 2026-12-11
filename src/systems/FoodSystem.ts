import type { ItemDef } from '../content/schema';
import type { EntityId } from '../ecs/Entity';
import type { Health } from '../ecs/components/Health';
import type { World } from '../ecs/World';
import type { Bag } from '../game/Bag';
import type { StatusEffectSystem } from './StatusEffectSystem';

export interface UseItemResult {
  used: boolean;
  healed: number;
  statusesApplied: string[];
}

/**
 * Eating from the bag (ARCHITECT §12.3): heal effects restore HP, status
 * effects apply through the status system. An item is consumed only when at
 * least one effect actually applies (no wasted food at full HP).
 */
export class FoodSystem {
  constructor(private readonly statuses: StatusEffectSystem) {}

  useItem(world: World, playerId: EntityId, bag: Bag, item: ItemDef, nowMs: number): UseItemResult {
    const rejected: UseItemResult = { used: false, healed: 0, statusesApplied: [] };
    if (bag.countOf(item.id) <= 0) return rejected;
    const effects = item.use ?? [];
    if (effects.length === 0) return rejected;

    const health = world.get<Health>(playerId, 'health');
    const healTotal = effects.reduce(
      (sum, effect) => sum + (effect.type === 'heal' ? effect.amount : 0),
      0,
    );
    const statusEffects = effects.filter((effect) => effect.type === 'status');
    const canHeal = healTotal > 0 && health !== undefined && health.hp < health.maxHp;
    if (!canHeal && statusEffects.length === 0) return rejected;

    if (bag.removeByItemId(item.id, 1) <= 0) return rejected;
    let healed = 0;
    if (canHeal && health) {
      healed = Math.min(health.maxHp - health.hp, healTotal);
      health.hp += healed;
    }
    const statusesApplied: string[] = [];
    for (const effect of statusEffects) {
      if (effect.type === 'status' && this.statuses.apply(world, playerId, effect.id, nowMs)) {
        statusesApplied.push(effect.id);
      }
    }
    return { used: true, healed, statusesApplied };
  }
}
