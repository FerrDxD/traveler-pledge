import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import type { Pickup } from '../../src/ecs/components/Pickup';
import { World } from '../../src/ecs/World';
import { createPickup } from '../../src/entities/createPickup';
import { createPlayer } from '../../src/entities/createPlayer';
import { Bag } from '../../src/game/Bag';
import { PickupSystem } from '../../src/systems/PickupSystem';
import { createStubRng } from '../../src/utils/Rng';

function makeBag(): Bag {
  const content = loadContent();
  return new Bag((itemId) => content.item(itemId).stackMax);
}

describe('PickupSystem.tryPickup', () => {
  it('moves the full quantity into the bag and destroys the pickup when it fits', () => {
    const world = new World();
    const bag = makeBag();
    const system = new PickupSystem();
    const pickupId = createPickup(world, 'item_strange_meat', 3, 100, 100);

    const result = system.tryPickup(world, pickupId, bag);
    expect(result).toEqual({
      pickupId,
      itemId: 'item_strange_meat',
      pickedQty: 3,
      remainingQty: 0,
      fullyPicked: true,
    });
    expect(world.getEntity(pickupId)).toBeUndefined();
    expect(bag.countOf('item_strange_meat')).toBe(3);
  });

  it('leaves the remainder in the world when the bag only partially fits', () => {
    const world = new World();
    const bag = makeBag();
    bag.add('item_strange_meat', 34); // 12 + 12 + 10 -> 2 free in the last stack
    const system = new PickupSystem();
    const pickupId = createPickup(world, 'item_strange_meat', 5, 0, 0);

    const result = system.tryPickup(world, pickupId, bag);
    expect(result?.pickedQty).toBe(2);
    expect(result?.remainingQty).toBe(3);
    expect(result?.fullyPicked).toBe(false);
    expect(world.get<Pickup>(pickupId, 'pickup')).toMatchObject({ qty: 3 });
    expect(bag.countOf('item_strange_meat')).toBe(36);
  });

  it('picks nothing when the bag is full and the pickup stays untouched', () => {
    const world = new World();
    const bag = makeBag();
    bag.add('item_strange_meat', 36);
    const system = new PickupSystem();
    const pickupId = createPickup(world, 'item_guild_letter', 1, 0, 0);

    const result = system.tryPickup(world, pickupId, bag);
    expect(result?.pickedQty).toBe(0);
    expect(world.get<Pickup>(pickupId, 'pickup')).toMatchObject({ qty: 1 });
  });

  it('returns null for missing or non-pickup entities', () => {
    const world = new World();
    const bag = makeBag();
    const system = new PickupSystem();
    const playerId = createPlayer(world, 0, 0);
    expect(system.tryPickup(world, 9999, bag)).toBeNull();
    expect(system.tryPickup(world, playerId, bag)).toBeNull();
  });
});

describe('PickupSystem overlapping', () => {
  it('finds pickups touched by the player collider only', () => {
    const world = new World();
    const playerId = createPlayer(world, 100, 100);
    const near = createPickup(world, 'item_strange_meat', 1, 108, 116);
    const far = createPickup(world, 'item_strange_meat', 1, 300, 300);
    const system = new PickupSystem();

    expect(system.findOverlapping(world, playerId)).toEqual([near]);
    expect(near).not.toBe(far);
  });
});

describe('PickupSystem.spawnEnemyDrops', () => {
  it('spawns rolled drops at the enemy position', () => {
    const world = new World();
    const content = loadContent();
    const grunt = content.enemy('enemy_demon_grunt');
    const system = new PickupSystem();

    // chance roll 0.5 <= 0.6 passes; qty roll 0.9 -> 1 + floor(0.9 * 2) = 2
    const ids = system.spawnEnemyDrops(world, grunt, 200, 160, createStubRng([0.5, 0.9]));
    expect(ids).toHaveLength(1);
    expect(world.get<Pickup>(ids[0]!, 'pickup')).toMatchObject({
      itemId: 'item_strange_meat',
      qty: 2,
    });
    expect(world.get(ids[0]!, 'transform')).toMatchObject({ x: 200, y: 160 });
  });

  it('spawns nothing when the chance roll fails or the enemy has no drops', () => {
    const world = new World();
    const content = loadContent();
    const system = new PickupSystem();

    expect(
      system.spawnEnemyDrops(
        world,
        content.enemy('enemy_demon_grunt'),
        0,
        0,
        createStubRng([0.99]),
      ),
    ).toEqual([]);
    expect(
      system.spawnEnemyDrops(world, content.enemy('enemy_slime'), 0, 0, createStubRng([0])),
    ).toEqual([]);
  });
});
