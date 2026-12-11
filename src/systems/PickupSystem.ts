import type { EnemyDef } from '../content/schema';
import type { EntityId } from '../ecs/Entity';
import type { Collider } from '../ecs/components/Collider';
import type { Pickup } from '../ecs/components/Pickup';
import type { Transform } from '../ecs/components/Transform';
import type { World } from '../ecs/World';
import { createPickup } from '../entities/createPickup';
import type { Bag } from '../game/Bag';
import type { Rng } from '../utils/Rng';
import { intersects } from '../utils/Rect';

export interface PickupResult {
  pickupId: EntityId;
  itemId: string;
  pickedQty: number;
  remainingQty: number;
  fullyPicked: boolean;
}

/** Half-size of the pickup touch box centred on the pickup transform. */
const TOUCH_HALF_SIZE = 6;

export class PickupSystem {
  /** Move as much as fits into the bag; any remainder stays on the pickup in the world. */
  tryPickup(world: World, pickupId: EntityId, bag: Bag): PickupResult | null {
    const pickup = world.get<Pickup>(pickupId, 'pickup');
    if (!pickup || !world.getEntity(pickupId)?.tags.has('pickup')) return null;
    const pickedQty = bag.add(pickup.itemId, pickup.qty);
    pickup.qty -= pickedQty;
    const fullyPicked = pickup.qty <= 0;
    if (fullyPicked) world.destroy(pickupId);
    return { pickupId, itemId: pickup.itemId, pickedQty, remainingQty: pickup.qty, fullyPicked };
  }

  findOverlapping(world: World, playerId: EntityId): EntityId[] {
    const transform = world.get<Transform>(playerId, 'transform');
    const collider = world.get<Collider>(playerId, 'collider');
    if (!transform || !collider) return [];
    const playerRect = {
      x: transform.x + collider.offsetX,
      y: transform.y + collider.offsetY,
      width: collider.width,
      height: collider.height,
    };
    const overlapping: EntityId[] = [];
    for (const entity of world.query(['pickup', 'transform'], ['pickup'])) {
      const pickupTransform = entity.components.get('transform') as Transform;
      const touchRect = {
        x: pickupTransform.x + 8 - TOUCH_HALF_SIZE,
        y: pickupTransform.y + 8 - TOUCH_HALF_SIZE,
        width: TOUCH_HALF_SIZE * 2,
        height: TOUCH_HALF_SIZE * 2,
      };
      if (intersects(playerRect, touchRect)) overlapping.push(entity.id);
    }
    return overlapping;
  }

  /** Roll each enemy drop (chance, then quantity in range) and spawn pickups at the corpse position. */
  spawnEnemyDrops(world: World, def: EnemyDef, x: number, y: number, rng: Rng): EntityId[] {
    const ids: EntityId[] = [];
    def.drops.forEach((drop, index) => {
      if (rng.next() > drop.chance) return;
      const [minQty, maxQty] = drop.qty;
      const qty = Math.min(maxQty, minQty + Math.floor(rng.next() * (maxQty - minQty + 1)));
      ids.push(createPickup(world, drop.itemId, qty, x + index * 8, y + index * 4));
    });
    return ids;
  }
}
