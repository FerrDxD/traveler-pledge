import type { EntityId } from '../ecs/Entity';
import type { Interactable, InteractableKind } from '../ecs/components/Interactable';
import type { World } from '../ecs/World';

export function createInteractable(
  world: World,
  kind: InteractableKind,
  refId: string,
  x: number,
  y: number,
  extra: { areaId?: string; toArea?: string; toSpawn?: string } = {},
): EntityId {
  if (!refId) throw new Error('Interactable refId must be non-empty.');
  if (!Number.isFinite(x) || !Number.isFinite(y))
    throw new RangeError('Interactable position must be finite.');
  const id = world.create(['interactable']);
  world.add(id, 'transform', { x, y, facing: 'down' });
  const interactable: Interactable = { kind, refId, consumed: false, ...extra };
  world.add(id, 'interactable', interactable);
  return id;
}
