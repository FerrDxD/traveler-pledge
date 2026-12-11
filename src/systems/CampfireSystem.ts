import type { AreaDef, ItemDef, RecipeDef } from '../content/schema';
import type { EntityId } from '../ecs/Entity';
import type { Health } from '../ecs/components/Health';
import type { Stamina } from '../ecs/components/Stamina';
import type { World } from '../ecs/World';
import type { Bag } from '../game/Bag';
import type { FlagStore } from '../game/FlagStore';
import { CookingSystem, type CookingUpdateResult } from './CookingSystem';
import { FoodSystem, type UseItemResult } from './FoodSystem';

export type CampfireInteractResult =
  { kind: 'denied' } | { kind: 'lit'; areaId: string } | { kind: 'menu'; areaId: string };

/**
 * Campfire rules (ARCHITECT §12.3): only safe areas have campfires, the first
 * interaction lights the fire (flag `campfire_lit:<areaId>`), later
 * interactions open the menu actions — cook, eat, or rest (full HP/stamina).
 */
export class CampfireSystem {
  constructor(
    private readonly deps: {
      flags: FlagStore;
      cooking: CookingSystem;
      food: FoodSystem;
    },
  ) {}

  isLit(areaId: string): boolean {
    return this.deps.flags.has(`campfire_lit:${areaId}`);
  }

  interact(area: AreaDef): CampfireInteractResult {
    if (!area.safe) return { kind: 'denied' };
    if (!this.isLit(area.id)) {
      this.deps.flags.set(`campfire_lit:${area.id}`);
      return { kind: 'lit', areaId: area.id };
    }
    return { kind: 'menu', areaId: area.id };
  }

  rest(world: World, playerId: EntityId): { healed: number; staminaRestored: number } {
    const health = world.get<Health>(playerId, 'health');
    const stamina = world.get<Stamina>(playerId, 'stamina');
    const healed = health ? health.maxHp - health.hp : 0;
    if (health) health.hp = health.maxHp;
    const staminaRestored = stamina ? stamina.max - stamina.value : 0;
    if (stamina) stamina.value = stamina.max;
    return { healed, staminaRestored };
  }

  startCooking(recipe: RecipeDef, bag: Bag, nowMs: number): boolean {
    return this.deps.cooking.start(recipe, bag, nowMs);
  }

  updateCooking(bag: Bag, nowMs: number): CookingUpdateResult {
    return this.deps.cooking.update(bag, nowMs);
  }

  eat(world: World, playerId: EntityId, bag: Bag, item: ItemDef, nowMs: number): UseItemResult {
    return this.deps.food.useItem(world, playerId, bag, item, nowMs);
  }
}
