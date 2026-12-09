import { Container, Graphics } from 'pixi.js';
import type { TiledTileLayer, TiledTilesetReference } from './parseTiledMap';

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
  constructor(
    readonly layer: TiledTileLayer,
    tileWidth: number,
    tileHeight: number,
    tilesets: readonly TiledTilesetReference[],
    emptyColor: number,
  ) {
    super();
    this.label = `tiles:${layer.name}`;
    for (let y = 0; y < layer.height; y += 1) {
      for (let x = 0; x < layer.width; x += 1) {
        const gid = getTileGid(layer, x, y);
        if (gid === 0) continue;
        const position = getTileWorldPosition(x, y, tileWidth, tileHeight);
        const color = colorForGid(gid, tilesets, emptyColor);
        const tile = new Graphics().rect(0, 0, tileWidth, tileHeight).fill(color);
        tile.position.set(position.x, position.y);
        this.addChild(tile);
      }
    }
  }
}

function colorForGid(
  gid: number,
  tilesets: readonly TiledTilesetReference[],
  fallback: number,
): number {
  const tileset = [...tilesets].reverse().find((candidate) => candidate.firstGid <= gid);
  if (!tileset) return fallback;
  const palette = [0x66845a, 0x7a7353, 0x586d78, 0x75616f];
  const tileId = gid - tileset.firstGid;
  return palette[tileId % palette.length] ?? fallback;
}
