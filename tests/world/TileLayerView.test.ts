import { describe, expect, it } from 'vitest';
import {
  getTileGid,
  getTileWorldPosition,
  getVisibleTileRange,
} from '../../src/world/TileLayerView';

describe('TileLayerView calculations', () => {
  it('maps tile coordinates to world pixel coordinates', () => {
    expect(getTileWorldPosition(3, 2, 16, 24)).toEqual({ x: 48, y: 48 });
  });

  it('includes tiles touching viewport edges and clamps to layer bounds', () => {
    expect(getVisibleTileRange(16, 16, 32, 32, 16, 16, 8, 6)).toEqual({
      startX: 1,
      startY: 1,
      endX: 2,
      endY: 2,
    });
    expect(getVisibleTileRange(-8, -8, 16, 16, 16, 16, 4, 4)).toEqual({
      startX: 0,
      startY: 0,
      endX: 0,
      endY: 0,
    });
  });

  it('returns nonzero tile gids and empty values for out-of-range coordinates', () => {
    const layer = { width: 2, height: 2, data: [0, 4, 8, 0] };

    expect(getTileGid(layer, 1, 0)).toBe(4);
    expect(getTileGid(layer, 0, 1)).toBe(8);
    expect(getTileGid(layer, 2, 0)).toBe(0);
  });
});
