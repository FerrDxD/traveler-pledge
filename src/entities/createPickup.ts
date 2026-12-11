import type { EntityId } from '../ecs/Entity';
import type { World } from '../ecs/World';

export function createPickup(
  world: World,
  itemId: string,
  qty: number,
  x: number,
  y: number,
): EntityId {
  if (!itemId) throw new Error('Pickup itemId must be non-empty.');
  if (!Number.isInteger(qty) || qty <= 0)
    throw new RangeError('Pickup qty must be a positive integer.');
  if (!Number.isFinite(x) || !Number.isFinite(y))
    throw new RangeError('Pickup position must be finite.');
  const id = world.create(['pickup']);
  world.add(id, 'transform', { x, y, facing: 'down' });
  world.add(id, 'pickup', { itemId, qty });
  world.add(id, 'spriteView', {
    assetId: `placeholder:item:${itemId}`,
    width: 12,
    height: 12,
    footOffsetY: 10,
  });
  return id;
}
