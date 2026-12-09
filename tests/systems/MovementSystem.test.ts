import { describe, expect, it } from 'vitest';
import { World } from '../../src/ecs/World';
import { MovementSystem } from '../../src/systems/MovementSystem';
import { createPlayer } from '../../src/entities/createPlayer';

describe('MovementSystem', () => {
  it('normalizes diagonal movement and updates facing by dominant input', () => {
    const world = new World();
    const id = createPlayer(world, 0, 0);
    const system = new MovementSystem();

    system.update(world, new Map([[id, { x: 1, y: 1 }]]));

    const mover = world.get<{ velocityX: number; velocityY: number }>(id, 'mover');
    expect(mover?.velocityX).toBeCloseTo(72 / Math.sqrt(2));
    expect(mover?.velocityY).toBeCloseTo(72 / Math.sqrt(2));
    expect(world.get(id, 'transform')).toMatchObject({ facing: 'down' });
  });

  it('stops velocity when input is absent', () => {
    const world = new World();
    const id = createPlayer(world, 0, 0);
    const system = new MovementSystem();

    system.update(world, new Map([[id, { x: 0, y: -1 }]]));
    system.update(world, new Map());

    expect(world.get(id, 'mover')).toMatchObject({ velocityX: 0, velocityY: 0 });
  });
});
