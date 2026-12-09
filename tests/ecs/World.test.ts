import { describe, expect, it } from 'vitest';
import { World } from '../../src/ecs/World';

describe('World', () => {
  it('stores, replaces, and queries components in creation order', () => {
    const world = new World();
    const first = world.create(['actor']);
    const second = world.create(['actor']);
    world.add(first, 'transform', { x: 3, y: 4 });
    world.add(second, 'transform', { x: 8, y: 9 });
    world.add(second, 'mover', { speed: 12 });
    world.add(first, 'mover', { speed: 10 });
    world.add(first, 'transform', { x: 5, y: 6 });

    expect(world.get(first, 'transform')).toEqual({ x: 5, y: 6 });
    expect(world.has(first, 'mover')).toBe(true);
    expect(world.query(['transform', 'mover']).map((entity) => entity.id)).toEqual([first, second]);
  });

  it('creates unique ids and removes destroyed entities from queries', () => {
    const world = new World();
    const first = world.create();
    const second = world.create();
    world.add(first, 'transform', { x: 0, y: 0 });
    world.add(second, 'transform', { x: 1, y: 1 });

    expect(second).not.toBe(first);
    expect(world.destroy(first)).toBe(true);
    expect(world.get(first, 'transform')).toBeUndefined();
    expect(world.query(['transform']).map((entity) => entity.id)).toEqual([second]);
  });
});
