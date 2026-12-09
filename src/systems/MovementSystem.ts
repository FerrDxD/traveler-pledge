import type { EntityId } from '../ecs/Entity';
import type { Mover } from '../ecs/components/Mover';
import type { Transform } from '../ecs/components/Transform';
import type { World } from '../ecs/World';

export interface MovementInput {
  x: number;
  y: number;
}

export class MovementSystem {
  update(world: World, inputs: ReadonlyMap<EntityId, MovementInput>): void {
    for (const entity of world.query(['transform', 'mover'])) {
      const transform = world.get<Transform>(entity.id, 'transform')!;
      const mover = world.get<Mover>(entity.id, 'mover')!;
      const input = inputs.get(entity.id);
      const x = input && Number.isFinite(input.x) ? Math.max(-1, Math.min(1, input.x)) : 0;
      const y = input && Number.isFinite(input.y) ? Math.max(-1, Math.min(1, input.y)) : 0;
      const magnitude = Math.hypot(x, y);
      const scale = magnitude > 1 ? 1 / magnitude : 1;
      mover.velocityX = x * scale * mover.speed;
      mover.velocityY = y * scale * mover.speed;

      if (Math.abs(x) > Math.abs(y) && x !== 0) transform.facing = x < 0 ? 'left' : 'right';
      else if (y !== 0) transform.facing = y < 0 ? 'up' : 'down';
    }
  }
}
