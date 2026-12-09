import { describe, expect, it } from 'vitest';
import { World } from '../../src/ecs/World';
import { CollisionSystem } from '../../src/systems/CollisionSystem';
import { createPlayer } from '../../src/entities/createPlayer';
import type { Transform } from '../../src/ecs/components/Transform';
import { TileCollisionGrid } from '../../src/world/TileCollisionGrid';

describe('CollisionSystem', () => {
  it('prevents diagonal movement from entering a wall tile', () => {
    const world = new World();
    const id = createPlayer(world, 0, 0);
    world.get<{ velocityX: number; velocityY: number }>(id, 'mover')!.velocityX = 120;
    world.get<{ velocityX: number; velocityY: number }>(id, 'mover')!.velocityY = 60;
    const grid = new TileCollisionGrid(4, 3, 16, 16, [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]);

    new CollisionSystem().update(world, grid, 0.2);

    const transform = world.get<Transform>(id, 'transform')!;
    const collider = world.get<{ width: number; height: number; offsetX: number; offsetY: number }>(
      id,
      'collider',
    )!;
    expect(
      grid.intersectsSolid({
        x: transform.x + collider.offsetX,
        y: transform.y + collider.offsetY,
        width: collider.width,
        height: collider.height,
      }),
    ).toBe(false);
    expect(transform.x).toBe(19);
    expect(transform.y).toBeGreaterThan(0);
  });

  it('blocks map boundaries and ignores invalid elapsed time', () => {
    const world = new World();
    const id = createPlayer(world, 0, 0);
    world.get<{ velocityX: number }>(id, 'mover')!.velocityX = -100;
    const system = new CollisionSystem();
    const grid = new TileCollisionGrid(3, 3, 16, 16, Array(9).fill(0));

    system.update(world, grid, 1 / 60);
    expect(world.get<Transform>(id, 'transform')?.x).toBe(0);
    system.update(world, grid, Number.NaN);
    expect(world.get<Transform>(id, 'transform')?.x).toBe(0);
  });
});
