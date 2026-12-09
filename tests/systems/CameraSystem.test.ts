import { describe, expect, it } from 'vitest';
import { World } from '../../src/ecs/World';
import { CameraSystem } from '../../src/systems/CameraSystem';
import { Camera } from '../../src/world/Camera';
import { createPlayer } from '../../src/entities/createPlayer';

describe('CameraSystem', () => {
  it('follows the player entity transform', () => {
    const world = new World();
    const playerId = createPlayer(world, 800, 450);
    const camera = new Camera(1600, 900, 480, 270);

    new CameraSystem().update(world, playerId, camera, 1 / 60);

    expect(camera.position).toEqual({ x: 560, y: 315 });
  });
});
