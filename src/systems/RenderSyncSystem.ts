import type { Entity, EntityId } from '../ecs/Entity';
import type { SpriteView } from '../ecs/components/SpriteView';
import type { Transform } from '../ecs/components/Transform';
import type { World } from '../ecs/World';
import { Container, Graphics } from 'pixi.js';

export interface RenderableEntity {
  id: EntityId;
  transform: Transform;
  spriteView: SpriteView;
  footY: number;
}

function createPlaceholderSprite(width: number, height: number): Graphics {
  const sprite = new Graphics();
  const headHeight = Math.max(4, Math.floor(height / 3));
  const bodyTop = headHeight - 1;
  const bodyHeight = Math.max(5, Math.floor(height / 3));
  const legTop = bodyTop + bodyHeight;
  const legWidth = Math.max(2, Math.floor(width / 4));
  const inset = Math.max(2, Math.floor(width / 4));

  sprite.rect(inset, 0, width - inset * 2, headHeight).fill(0x765047);
  sprite.rect(inset - 1, bodyTop, width - (inset - 1) * 2, bodyHeight).fill(0x547c68);
  sprite.rect(inset, legTop, legWidth, Math.max(1, height - legTop)).fill(0x495266);
  sprite
    .rect(width - inset - legWidth, legTop, legWidth, Math.max(1, height - legTop))
    .fill(0x495266);
  return sprite;
}

export class RenderSyncSystem {
  getSortedEntities(world: World): RenderableEntity[] {
    const renderables = world.query(['transform', 'spriteView']).map((entity: Entity) => {
      const transform = entity.components.get('transform') as Transform;
      const spriteView = entity.components.get('spriteView') as SpriteView;
      return {
        id: entity.id,
        transform,
        spriteView,
        footY: transform.y + spriteView.footOffsetY,
      };
    });
    return renderables.sort((a, b) => a.footY - b.footY || a.id - b.id);
  }

  sync(world: World, entityLayer: Container): void {
    const entities = this.getSortedEntities(world);
    const byId = new Map(entities.map((entity) => [entity.id, entity]));
    const children = new Map(
      entityLayer.children.map((child) => [Number(child.label.replace('entity:', '')), child]),
    );
    for (const entity of entities) {
      const child = children.get(entity.id);
      const view =
        child ?? createPlaceholderSprite(entity.spriteView.width, entity.spriteView.height);
      view.label = `entity:${entity.id}`;
      view.position.set(Math.round(entity.transform.x), Math.round(entity.transform.y));
      if (!child) entityLayer.addChild(view);
    }
    for (const [id, child] of children) {
      if (!byId.has(id)) {
        entityLayer.removeChild(child);
        child.destroy();
      }
    }
    for (const entity of entities) {
      const child = entityLayer.children.find(
        (candidate) => candidate.label === `entity:${entity.id}`,
      );
      if (child) entityLayer.addChild(child);
    }
  }
}
