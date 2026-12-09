import { describe, expect, it } from 'vitest';
import { TileCollisionGrid } from '../../src/world/TileCollisionGrid';

describe('TileCollisionGrid', () => {
  it('treats nonzero tile ids and out-of-map coordinates as solid', () => {
    const grid = new TileCollisionGrid(2, 2, 16, 16, [0, 1, 0, 0]);

    expect(grid.isSolidAtPixel(0, 0)).toBe(false);
    expect(grid.isSolidAtPixel(16, 0)).toBe(true);
    expect(grid.isSolidAtPixel(-0.01, 0)).toBe(true);
    expect(grid.isSolidAtPixel(32, 0)).toBe(true);
  });

  it('does not count a rectangle merely touching a solid tile edge as overlapping', () => {
    const grid = new TileCollisionGrid(2, 1, 16, 16, [0, 1]);

    expect(grid.intersectsSolid({ x: 0, y: 0, width: 16, height: 16 })).toBe(false);
    expect(grid.intersectsSolid({ x: 1, y: 0, width: 16, height: 16 })).toBe(true);
  });
});
