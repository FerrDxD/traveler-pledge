import type { Collider } from '../ecs/components/Collider';
import type { Mover } from '../ecs/components/Mover';
import type { Transform } from '../ecs/components/Transform';
import type { World } from '../ecs/World';
import type { TileCollisionGrid } from '../world/TileCollisionGrid';

export class CollisionSystem {
  update(world: World, grid: TileCollisionGrid, dtSec: number): void {
    if (!Number.isFinite(dtSec) || dtSec <= 0) return;

    for (const entity of world.query(['transform', 'mover', 'collider'])) {
      const transform = world.get<Transform>(entity.id, 'transform')!;
      const mover = world.get<Mover>(entity.id, 'mover')!;
      const collider = world.get<Collider>(entity.id, 'collider')!;
      if (!collider.solid) {
        transform.x += mover.velocityX * dtSec;
        transform.y += mover.velocityY * dtSec;
        continue;
      }

      const deltaX = mover.velocityX * dtSec;
      const deltaY = mover.velocityY * dtSec;
      const stepsX = Math.max(1, Math.ceil(Math.abs(deltaX)));
      const stepsY = Math.max(1, Math.ceil(Math.abs(deltaY)));
      const stepX = deltaX / stepsX;
      const stepY = deltaY / stepsY;
      for (let step = 0; step < stepsX; step++) {
        const nextX = transform.x + stepX;
        const horizontal = {
          x: nextX + collider.offsetX,
          y: transform.y + collider.offsetY,
          width: collider.width,
          height: collider.height,
        };
        const clampedX = Math.max(
          0,
          Math.min(grid.pixelWidth - collider.offsetX - collider.width, nextX),
        );
        if (clampedX === nextX && !grid.intersectsSolid(horizontal)) transform.x = nextX;
        else mover.velocityX = 0;
      }

      for (let step = 0; step < stepsY; step++) {
        const nextY = transform.y + stepY;
        const vertical = {
          x: transform.x + collider.offsetX,
          y: nextY + collider.offsetY,
          width: collider.width,
          height: collider.height,
        };
        const clampedY = Math.max(
          0,
          Math.min(grid.pixelHeight - collider.offsetY - collider.height, nextY),
        );
        if (clampedY === nextY && !grid.intersectsSolid(vertical)) transform.y = nextY;
        else mover.velocityY = 0;
      }
    }
  }
}
