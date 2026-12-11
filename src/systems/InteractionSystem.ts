import type { NoteDef } from '../content/schema';
import type { EntityId } from '../ecs/Entity';
import type { Interactable } from '../ecs/components/Interactable';
import type { Pickup } from '../ecs/components/Pickup';
import type { Transform } from '../ecs/components/Transform';
import type { World } from '../ecs/World';
import { createPickup } from '../entities/createPickup';
import type { Bag } from '../game/Bag';
import type { FlagStore } from '../game/FlagStore';
import type { Journal } from '../game/Journal';
import type { PickupSystem } from './PickupSystem';

export type InteractionResult =
  | { kind: 'none' }
  | { kind: 'pickup'; pickupId: EntityId; itemId: string; pickedQty: number; remainingQty: number }
  | { kind: 'note'; noteId: string; collected: boolean; missingFlags: string[] }
  | {
      kind: 'chest';
      lootTable: string;
      opened: boolean;
      grants: Array<{ itemId: string; requestedQty: number; addedQty: number }>;
    }
  | { kind: 'campfire'; areaId: string }
  | { kind: 'trigger'; event: string }
  | { kind: 'npc'; dialogId: string }
  | { kind: 'door'; toArea: string; toSpawn: string };

export interface InteractionHooks {
  openDialog?: (dialogId: string) => void;
  trigger?: (event: string) => void;
  campfire?: (areaId: string) => void;
  chestLoot?: (lootTable: string) => readonly { itemId: string; qty: number }[];
}

export interface InteractionSystemDeps {
  flags: FlagStore;
  journal: Journal;
  bag: Bag;
  pickups: PickupSystem;
  notesById: ReadonlyMap<string, NoteDef>;
  hooks?: InteractionHooks;
  rangePx?: number;
}

interface NearbyCandidate {
  entityId: EntityId;
  distance: number;
  interactable?: Interactable;
}

export class InteractionSystem {
  private readonly rangePx: number;

  constructor(private readonly deps: InteractionSystemDeps) {
    this.rangePx = deps.rangePx ?? 28;
    if (!Number.isFinite(this.rangePx) || this.rangePx < 0) {
      throw new RangeError('Interaction range must be finite and non-negative.');
    }
  }

  findNearby(world: World, playerId: EntityId): NearbyCandidate | undefined {
    const playerTransform = world.get<Transform>(playerId, 'transform');
    if (!playerTransform) return undefined;
    const playerCenter = { x: playerTransform.x + 8, y: playerTransform.y + 12 };
    let best: NearbyCandidate | undefined;
    const consider = (entityId: EntityId, transform: Transform, interactable?: Interactable) => {
      const distance = Math.hypot(
        transform.x + 8 - playerCenter.x,
        transform.y + 12 - playerCenter.y,
      );
      if (distance > this.rangePx) return;
      if (!best || distance < best.distance) best = { entityId, distance, interactable };
    };
    for (const entity of world.query(['interactable', 'transform'], ['interactable'])) {
      const interactable = entity.components.get('interactable') as Interactable;
      if (interactable.consumed) continue;
      consider(entity.id, entity.components.get('transform') as Transform, interactable);
    }
    for (const entity of world.query(['pickup', 'transform'], ['pickup'])) {
      consider(entity.id, entity.components.get('transform') as Transform);
    }
    return best;
  }

  interact(world: World, playerId: EntityId): InteractionResult {
    const nearby = this.findNearby(world, playerId);
    if (!nearby) return { kind: 'none' };

    const pickup = world.get<Pickup>(nearby.entityId, 'pickup');
    if (pickup && world.getEntity(nearby.entityId)?.tags.has('pickup')) {
      const result = this.deps.pickups.tryPickup(world, nearby.entityId, this.deps.bag);
      if (!result) return { kind: 'none' };
      return {
        kind: 'pickup',
        pickupId: result.pickupId,
        itemId: result.itemId,
        pickedQty: result.pickedQty,
        remainingQty: result.remainingQty,
      };
    }

    const interactable = nearby.interactable;
    if (!interactable) return { kind: 'none' };
    switch (interactable.kind) {
      case 'npc':
        this.deps.hooks?.openDialog?.(interactable.refId);
        return { kind: 'npc', dialogId: interactable.refId };
      case 'trigger':
        this.deps.hooks?.trigger?.(interactable.refId);
        return { kind: 'trigger', event: interactable.refId };
      case 'campfire': {
        const areaId = interactable.areaId ?? interactable.refId;
        this.deps.hooks?.campfire?.(areaId);
        return { kind: 'campfire', areaId };
      }
      case 'door':
        return {
          kind: 'door',
          toArea: interactable.toArea ?? '',
          toSpawn: interactable.toSpawn ?? '',
        };
      case 'note': {
        const def = this.deps.notesById.get(interactable.refId);
        if (!def)
          return { kind: 'note', noteId: interactable.refId, collected: false, missingFlags: [] };
        const missingFlags = this.deps.journal.missingFlags(def, this.deps.flags);
        if (!this.deps.journal.collect(def, this.deps.flags)) {
          return { kind: 'note', noteId: def.id, collected: false, missingFlags };
        }
        world.destroy(nearby.entityId);
        return { kind: 'note', noteId: def.id, collected: true, missingFlags: [] };
      }
      case 'chest': {
        const grants: Array<{ itemId: string; requestedQty: number; addedQty: number }> = [];
        const loot = this.deps.hooks?.chestLoot?.(interactable.refId) ?? [];
        const chestTransform = world.get<Transform>(nearby.entityId, 'transform');
        for (const grant of loot) {
          const addedQty = this.deps.bag.add(grant.itemId, grant.qty);
          grants.push({ itemId: grant.itemId, requestedQty: grant.qty, addedQty });
          const leftover = grant.qty - addedQty;
          if (leftover > 0 && chestTransform) {
            createPickup(world, grant.itemId, leftover, chestTransform.x, chestTransform.y);
          }
        }
        interactable.consumed = true;
        return { kind: 'chest', lootTable: interactable.refId, opened: true, grants };
      }
    }
  }
}
