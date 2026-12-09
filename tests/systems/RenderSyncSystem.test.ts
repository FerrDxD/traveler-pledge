import { describe, expect, it } from 'vitest';
import { Container } from 'pixi.js';
import { World } from '../../src/ecs/World';
import type { SpriteView } from '../../src/ecs/components/SpriteView';
import type { Transform } from '../../src/ecs/components/Transform';
import { RenderSyncSystem } from '../../src/systems/RenderSyncSystem';

describe('RenderSyncSystem', () => {
  it('sorts entities by foot Y and preserves creation order for ties', () => {
    const world = new World();
    const createRenderable = (y: number, footOffsetY: number): number => {
      const id = world.create();
      world.add<Transform>(id, 'transform', { x: 0, y, facing: 'down' });
      world.add<SpriteView>(id, 'spriteView', {
        assetId: 'placeholder',
        width: 16,
        height: 24,
        footOffsetY,
      });
      return id;
    };
    const first = createRenderable(20, 4);
    const second = createRenderable(10, 8);
    const third = createRenderable(20, 4);

    expect(new RenderSyncSystem().getSortedEntities(world).map(({ id }) => id)).toEqual([
      second,
      first,
      third,
    ]);
  });

  it('synchronizes rounded positions, sorted order, and removes destroyed views', () => {
    const world = new World();
    const first = world.create();
    world.add<Transform>(first, 'transform', { x: 2.4, y: 20, facing: 'down' });
    world.add<SpriteView>(first, 'spriteView', {
      assetId: 'placeholder',
      width: 16,
      height: 24,
      footOffsetY: 4,
    });
    const second = world.create();
    world.add<Transform>(second, 'transform', { x: 4.6, y: 8, facing: 'down' });
    world.add<SpriteView>(second, 'spriteView', {
      assetId: 'placeholder',
      width: 16,
      height: 24,
      footOffsetY: 8,
    });
    const layer = new Container();
    const renderer = new RenderSyncSystem();

    renderer.sync(world, layer);
    expect(layer.children.map((child) => child.label)).toEqual([
      `entity:${second}`,
      `entity:${first}`,
    ]);
    expect(layer.children[1]?.position.x).toBe(2);

    world.destroy(first);
    renderer.sync(world, layer);
    expect(layer.children.map((child) => child.label)).toEqual([`entity:${second}`]);
  });
});
