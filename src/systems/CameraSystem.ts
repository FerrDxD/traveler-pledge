import type { EntityId } from '../ecs/Entity';
import type { Transform } from '../ecs/components/Transform';
import type { World } from '../ecs/World';
import type { Camera } from '../world/Camera';

export class CameraSystem {
  update(world: World, targetId: EntityId, camera: Camera, dtSec: number): void {
    const transform = world.get<Transform>(targetId, 'transform');
    if (!transform) return;
    camera.follow(transform.x, transform.y, dtSec);
  }
}
