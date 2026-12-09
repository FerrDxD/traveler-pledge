import { describe, expect, it } from 'vitest';
import { World } from '../../src/ecs/World';
import { createPlayer } from '../../src/entities/createPlayer';

describe('createPlayer', () => {
  it('creates a player entity with transform, movement, and collision data', () => {
    const world = new World();
    const playerId = createPlayer(world, 32, 48);
    const player = world.getEntity(playerId);

    expect(player?.tags.has('player')).toBe(true);
    expect(world.get(playerId, 'transform')).toMatchObject({ x: 32, y: 48, facing: 'down' });
    expect(world.get(playerId, 'mover')).toMatchObject({ speed: expect.any(Number) });
    expect(world.get(playerId, 'collider')).toMatchObject({
      width: expect.any(Number),
      height: expect.any(Number),
    });
  });
});
