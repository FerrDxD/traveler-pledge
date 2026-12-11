import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import type { Health } from '../../src/ecs/components/Health';
import type { Stamina } from '../../src/ecs/components/Stamina';
import { World } from '../../src/ecs/World';
import { createPlayer } from '../../src/entities/createPlayer';
import { Bag } from '../../src/game/Bag';
import { FlagStore } from '../../src/game/FlagStore';
import { CampfireSystem } from '../../src/systems/CampfireSystem';
import { CookingSystem } from '../../src/systems/CookingSystem';
import { FoodSystem } from '../../src/systems/FoodSystem';
import { StatusEffectSystem } from '../../src/systems/StatusEffectSystem';

function setup() {
  const world = new World();
  const content = loadContent();
  const playerId = createPlayer(world, 0, 0);
  const flags = new FlagStore();
  const bag = new Bag((itemId) => content.item(itemId).stackMax);
  const cooking = new CookingSystem();
  const statuses = new StatusEffectSystem(new Map(content.statuses().map((s) => [s.id, s])));
  const food = new FoodSystem(statuses);
  const campfire = new CampfireSystem({ flags, cooking, food });
  return { world, content, playerId, flags, bag, cooking, campfire };
}

describe('CampfireSystem.interact', () => {
  it('denies campfires outside safe areas without setting flags', () => {
    const { content, campfire, flags } = setup();
    expect(campfire.interact(content.area('area_forest'))).toEqual({ kind: 'denied' });
    expect(flags.has('campfire_lit:area_forest')).toBe(false);
  });

  it('lights the campfire on first interaction in a safe area, then offers the menu', () => {
    const { content, campfire, flags } = setup();
    const cave = content.area('area_cave');
    expect(campfire.interact(cave)).toEqual({ kind: 'lit', areaId: 'area_cave' });
    expect(flags.has('campfire_lit:area_cave')).toBe(true);
    expect(campfire.isLit('area_cave')).toBe(true);
    expect(campfire.interact(cave)).toEqual({ kind: 'menu', areaId: 'area_cave' });
  });
});

describe('CampfireSystem actions', () => {
  it('rest restores HP and stamina to full', () => {
    const { world, playerId, campfire } = setup();
    world.get<Health>(playerId, 'health')!.hp = 10;
    world.get<Stamina>(playerId, 'stamina')!.value = 5;
    expect(campfire.rest(world, playerId)).toEqual({ healed: 60, staminaRestored: 95 });
    expect(world.get<Health>(playerId, 'health')!.hp).toBe(70);
    expect(world.get<Stamina>(playerId, 'stamina')!.value).toBe(100);
  });

  it('starts cooking and completes into the bag through the campfire', () => {
    const { world: _world, content, bag, campfire } = setup();
    void _world;
    bag.add('item_strange_meat', 1);
    expect(campfire.startCooking(content.recipe('recipe_roast_meat'), bag, 0)).toBe(true);
    expect(campfire.updateCooking(bag, 3000)).toEqual({
      completed: true,
      outputItemId: 'item_cooked_meat',
      addedQty: 1,
      leftoverQty: 0,
    });
    expect(bag.countOf('item_cooked_meat')).toBe(1);
  });

  it('eats cooked food through the campfire food action', () => {
    const { world, content, playerId, bag, campfire } = setup();
    bag.add('item_cooked_meat', 1);
    world.get<Health>(playerId, 'health')!.hp = 40;
    const result = campfire.eat(world, playerId, bag, content.item('item_cooked_meat'), 0);
    expect(result.used).toBe(true);
    expect(world.get<Health>(playerId, 'health')!.hp).toBe(48);
  });
});
