import type { EntityId } from '../ecs/Entity';
import type { Collider } from '../ecs/components/Collider';
import type { Mover } from '../ecs/components/Mover';
import type { Transform } from '../ecs/components/Transform';
import type { World } from '../ecs/World';

// Provisional movement/collider values; tune after the prototype is playable.
const PLAYER_SPEED = 72;
const PLAYER_COLLIDER: Collider = {
  width: 10,
  height: 8,
  offsetX: 3,
  offsetY: 16,
  solid: true,
};

export function createPlayer(world: World, x: number, y: number): EntityId {
  const id = world.create(['player']);
  const transform: Transform = { x, y, facing: 'down' };
  const mover: Mover = { speed: PLAYER_SPEED, velocityX: 0, velocityY: 0 };
  world.add(id, 'transform', transform);
  world.add(id, 'mover', mover);
  world.add(id, 'collider', { ...PLAYER_COLLIDER });
  return id;
}
