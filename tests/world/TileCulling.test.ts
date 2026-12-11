import { describe, expect, it } from 'vitest';
import type { TiledTileLayer } from '../../src/world/parseTiledMap';
import {
  TileChunkView,
  getChunkBounds,
  getVisibleChunks,
  chunkIntersectsRange,
} from '../../src/world/TileChunkView';
import { TileLayerView } from '../../src/world/TileLayerView';

const tilesets = [{ firstGid: 1, source: 'placeholder.tsj' }];

function makeLayer(width: number, height: number, gid = 1): TiledTileLayer {
  return {
    id: 1,
    name: 'ground',
    type: 'tilelayer',
    width,
    height,
    data: Array<number>(width * height).fill(gid),
  };
}

describe('tile chunk bounds', () => {
  it('clamps chunk bounds to layer edges', () => {
    expect(getChunkBounds(0, 0, 8, 20, 18)).toEqual({
      chunkX: 0,
      chunkY: 0,
      startX: 0,
      startY: 0,
      endX: 7,
      endY: 7,
    });
    expect(getChunkBounds(2, 2, 8, 20, 18)).toEqual({
      chunkX: 2,
      chunkY: 2,
      startX: 16,
      startY: 16,
      endX: 19,
      endY: 17,
    });
    expect(getChunkBounds(3, 0, 8, 20, 18)).toBeUndefined();
    expect(getChunkBounds(-1, 0, 8, 20, 18)).toBeUndefined();
  });

  it('includes chunks intersecting the visible range, including edge-touching chunks', () => {
    const chunks = getVisibleChunks({ startX: 8, startY: 0, endX: 15, endY: 7 }, 8, 24, 16);
    expect(chunks).toEqual([{ chunkX: 1, chunkY: 0 }]);

    const bounds = getChunkBounds(1, 0, 8, 24, 16)!;
    expect(chunkIntersectsRange(bounds, { startX: 16, startY: 0, endX: 20, endY: 3 })).toBe(false);
    expect(chunkIntersectsRange(bounds, { startX: 15, startY: 7, endX: 20, endY: 9 })).toBe(true);
  });

  it('returns no chunks for an empty range beyond the layer', () => {
    expect(getVisibleChunks({ startX: 24, startY: 0, endX: 23, endY: 3 }, 8, 24, 16)).toEqual([]);
  });
});

describe('TileChunkView culling', () => {
  it('shows only chunks intersecting the visible tile range', () => {
    const view = new TileChunkView(makeLayer(24, 16), 16, 16, tilesets, 0x66845a, 8);

    view.setVisibleRange({ startX: 0, startY: 0, endX: 7, endY: 7 });

    const visible = view.chunks.filter((chunk) => chunk.visible).map((chunk) => chunk.label);
    expect(visible).toEqual(['chunk:ground:0:0']);
    expect(view.chunks).toHaveLength(6);
  });

  it('hides every chunk for a range beyond the map and updates for a camera rectangle', () => {
    const view = new TileChunkView(makeLayer(24, 16), 16, 16, tilesets, 0x66845a, 8);

    view.updateForCamera(16 * 8, 0, 128, 128);
    expect(view.chunks.filter((chunk) => chunk.visible).map((chunk) => chunk.label)).toEqual([
      'chunk:ground:1:0',
    ]);

    view.updateForCamera(10_000, 10_000, 128, 128);
    expect(view.chunks.every((chunk) => !chunk.visible)).toBe(true);
  });

  it('handles negative camera offsets by clamping to the first chunk', () => {
    const view = new TileChunkView(makeLayer(24, 16), 16, 16, tilesets, 0x66845a, 8);

    view.updateForCamera(-32, -32, 64, 64);

    expect(view.chunks.filter((chunk) => chunk.visible).map((chunk) => chunk.label)).toEqual([
      'chunk:ground:0:0',
    ]);
  });

  it('delegates culling through TileLayerView without changing rendered tile count', () => {
    const layerView = new TileLayerView(makeLayer(24, 16), 16, 16, tilesets, 0x66845a, 8);
    const totalTiles = layerView.chunks.reduce((sum, chunk) => sum + chunk.children.length, 0);

    layerView.setVisibleRange({ startX: 16, startY: 8, endX: 23, endY: 15 });

    expect(totalTiles).toBe(24 * 16);
    expect(layerView.chunks.filter((chunk) => chunk.visible).map((chunk) => chunk.label)).toEqual([
      'chunk:ground:2:1',
    ]);
  });
});
