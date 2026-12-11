import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import { World } from '../../src/ecs/World';
import { createPlayer } from '../../src/entities/createPlayer';
import { Bag } from '../../src/game/Bag';
import { FoodSystem } from '../../src/systems/FoodSystem';
import { StatusEffectSystem } from '../../src/systems/StatusEffectSystem';
import type { Health } from '../../src/ecs/components/Health';
import type { StatusEffects } from '../../src/ecs/components/StatusEffects';

function setup() {
  const world = new World();
  const content = loadContent();
  const playerId = createPlayer(world, 0, 0);
  const bag = new Bag((itemId) => content.item(itemId).stackMax);
  const statuses = new StatusEffectSystem(new Map(content.statuses().map((s) => [s.id, s])));
  const food = new FoodSystem(statuses);
  return { world, content, playerId, bag, statuses, food };
}

describe('FoodSystem.useItem', () => {
  it('heals with cooked meat and consumes one unit', () => {
    const { world, content, playerId, bag, food } = setup();
    bag.add('item_cooked_meat', 2);
    world.get<Health>(playerId, 'health')!.hp = 50;

    const result = food.useItem(world, playerId, bag, content.item('item_cooked_meat'), 1000);
    expect(result).toEqual({ used: true, healed: 8, statusesApplied: [] });
    expect(world.get<Health>(playerId, 'health')!.hp).toBe(58);
    expect(bag.countOf('item_cooked_meat')).toBe(1);
  });

  it('clamps healing at max HP and still consumes when healing applies', () => {
    const { world, content, playerId, bag, food } = setup();
    bag.add('item_cooked_meat', 1);
    world.get<Health>(playerId, 'health')!.hp = 68;
    const result = food.useItem(world, playerId, bag, content.item('item_cooked_meat'), 0);
    expect(result.healed).toBe(2);
    expect(world.get<Health>(playerId, 'health')!.hp).toBe(70);
  });

  it('does not consume a heal-only item at full HP', () => {
    const { world, content, playerId, bag, food } = setup();
    bag.add('item_cooked_meat', 1);
    const result = food.useItem(world, playerId, bag, content.item('item_cooked_meat'), 0);
    expect(result).toEqual({ used: false, healed: 0, statusesApplied: [] });
    expect(bag.countOf('item_cooked_meat')).toBe(1);
  });

  it('applies poison when eating raw meat', () => {
    const { world, content, playerId, bag, food } = setup();
    bag.add('item_strange_meat', 1);
    const result = food.useItem(world, playerId, bag, content.item('item_strange_meat'), 500);
    expect(result).toEqual({ used: true, healed: 0, statusesApplied: ['poison'] });
    expect(bag.countOf('item_strange_meat')).toBe(0);
    expect(world.get<StatusEffects>(playerId, 'statusEffects')!.active.map((s) => s.defId)).toEqual(
      ['poison'],
    );
  });

  it('cannot use items not in the bag or without use effects', () => {
    const { world, content, playerId, bag, food } = setup();
    expect(food.useItem(world, playerId, bag, content.item('item_cooked_meat'), 0).used).toBe(
      false,
    );
    bag.add('item_guild_letter', 1);
    expect(food.useItem(world, playerId, bag, content.item('item_guild_letter'), 0).used).toBe(
      false,
    );
    expect(bag.countOf('item_guild_letter')).toBe(1);
  });
});
