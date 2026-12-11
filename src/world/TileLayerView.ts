import { Container, Graphics } from 'pixi.js';
import type { ObjectPool } from '../utils/ObjectPool';
import type { TiledTileLayer, TiledTilesetReference } from './parseTiledMap';
import { TileChunkView } from './TileChunkView';

export interface VisibleTileRange {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export function getTileWorldPosition(
  tileX: number,
  tileY: number,
  tileWidth: number,
  tileHeight: number,
): { x: number; y: number } {
  return { x: tileX * tileWidth, y: tileY * tileHeight };
}

export function getVisibleTileRange(
  cameraX: number,
  cameraY: number,
  viewportWidth: number,
  viewportHeight: number,
  tileWidth: number,
  tileHeight: number,
  layerWidth: number,
  layerHeight: number,
): VisibleTileRange {
  const startX = Math.min(layerWidth, Math.max(0, Math.floor(cameraX / tileWidth)));
  const startY = Math.min(layerHeight, Math.max(0, Math.floor(cameraY / tileHeight)));
  const endX = Math.min(layerWidth - 1, Math.ceil((cameraX + viewportWidth) / tileWidth) - 1);
  const endY = Math.min(layerHeight - 1, Math.ceil((cameraY + viewportHeight) / tileHeight) - 1);

  return {
    startX,
    startY,
    endX: Math.max(startX - 1, endX),
    endY: Math.max(startY - 1, endY),
  };
}

export function getTileGid(
  layer: Pick<TiledTileLayer, 'width' | 'height' | 'data'>,
  x: number,
  y: number,
): number {
  if (x < 0 || y < 0 || x >= layer.width || y >= layer.height) return 0;
  return layer.data[y * layer.width + x] ?? 0;
}

/** A deliberately provisional colour renderer until licensed tileset textures are supplied. */
export class TileLayerView extends Container {
  private readonly chunkView: TileChunkView;

  constructor(
    readonly layer: TiledTileLayer,
    tileWidth: number,
    tileHeight: number,
    tilesets: readonly TiledTilesetReference[],
    emptyColor: number,
    chunkTiles = 8,
    tilePool?: ObjectPool<Graphics>,
  ) {
    super();
    this.label = `tiles:${layer.name}`;
    this.chunkView = new TileChunkView(
      layer,
      tileWidth,
      tileHeight,
      tilesets,
      emptyColor,
      chunkTiles,
      tilePool,
    );
    this.addChild(this.chunkView);
  }

  get chunks(): readonly Container[] {
    return this.chunkView.chunks;
  }

  setVisibleRange(range: VisibleTileRange): VisibleTileRange {
    return this.chunkView.setVisibleRange(range);
  }

  updateForCamera(
    cameraX: number,
    cameraY: number,
    viewportWidth: number,
    viewportHeight: number,
  ): VisibleTileRange {
    return this.chunkView.updateForCamera(cameraX, cameraY, viewportWidth, viewportHeight);
  }
}
