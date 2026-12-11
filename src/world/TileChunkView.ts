import { Container, Graphics } from 'pixi.js';
import type { ObjectPool } from '../utils/ObjectPool';
import type { TiledTileLayer, TiledTilesetReference } from './parseTiledMap';
import {
  getVisibleTileRange,
  getTileGid,
  getTileWorldPosition,
  type VisibleTileRange,
} from './TileLayerView';

export interface ChunkBounds {
  chunkX: number;
  chunkY: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface ChunkCoord {
  chunkX: number;
  chunkY: number;
}

export function getChunkBounds(
  chunkX: number,
  chunkY: number,
  chunkTiles: number,
  layerWidth: number,
  layerHeight: number,
): ChunkBounds | undefined {
  if (
    !Number.isInteger(chunkX) ||
    !Number.isInteger(chunkY) ||
    !Number.isInteger(chunkTiles) ||
    chunkTiles <= 0 ||
    chunkX < 0 ||
    chunkY < 0
  ) {
    return undefined;
  }
  const startX = chunkX * chunkTiles;
  const startY = chunkY * chunkTiles;
  if (startX >= layerWidth || startY >= layerHeight) return undefined;
  return {
    chunkX,
    chunkY,
    startX,
    startY,
    endX: Math.min(layerWidth - 1, startX + chunkTiles - 1),
    endY: Math.min(layerHeight - 1, startY + chunkTiles - 1),
  };
}

export function chunkIntersectsRange(bounds: ChunkBounds, range: VisibleTileRange): boolean {
  return (
    bounds.endX >= range.startX &&
    bounds.startX <= range.endX &&
    bounds.endY >= range.startY &&
    bounds.startY <= range.endY
  );
}

export function getVisibleChunks(
  range: VisibleTileRange,
  chunkTiles: number,
  layerWidth: number,
  layerHeight: number,
): ChunkCoord[] {
  if (
    !Number.isInteger(chunkTiles) ||
    chunkTiles <= 0 ||
    range.endX < range.startX ||
    range.endY < range.startY
  ) {
    return [];
  }
  const chunks: ChunkCoord[] = [];
  const firstChunkX = Math.floor(range.startX / chunkTiles);
  const lastChunkX = Math.floor(range.endX / chunkTiles);
  const firstChunkY = Math.floor(range.startY / chunkTiles);
  const lastChunkY = Math.floor(range.endY / chunkTiles);
  for (let chunkY = firstChunkY; chunkY <= lastChunkY; chunkY += 1) {
    for (let chunkX = firstChunkX; chunkX <= lastChunkX; chunkX += 1) {
      if (getChunkBounds(chunkX, chunkY, chunkTiles, layerWidth, layerHeight)) {
        chunks.push({ chunkX, chunkY });
      }
    }
  }
  return chunks;
}

/** Provisional colour tiles grouped into chunks so off-screen chunks can be hidden. */
export class TileChunkView extends Container {
  readonly chunks: Container[] = [];
  private readonly tilePool?: ObjectPool<Graphics>;
  private readonly pooledTiles = new Set<Graphics>();

  constructor(
    readonly layer: TiledTileLayer,
    private readonly tileWidth: number,
    private readonly tileHeight: number,
    tilesets: readonly TiledTilesetReference[],
    emptyColor: number,
    readonly chunkTiles = 8,
    tilePool?: ObjectPool<Graphics>,
  ) {
    super();
    this.label = `tiles:${layer.name}`;
    this.tilePool = tilePool;
    if (!Number.isInteger(chunkTiles) || chunkTiles <= 0) {
      throw new Error('TileChunkView chunkTiles must be a positive integer');
    }
    const chunkColumns = Math.ceil(layer.width / chunkTiles);
    const chunkRows = Math.ceil(layer.height / chunkTiles);
    for (let chunkY = 0; chunkY < chunkRows; chunkY += 1) {
      for (let chunkX = 0; chunkX < chunkColumns; chunkX += 1) {
        const bounds = getChunkBounds(chunkX, chunkY, chunkTiles, layer.width, layer.height);
        if (!bounds) continue;
        const chunk = new Container();
        chunk.label = `chunk:${layer.name}:${chunkX}:${chunkY}`;
        for (let y = bounds.startY; y <= bounds.endY; y += 1) {
          for (let x = bounds.startX; x <= bounds.endX; x += 1) {
            const gid = getTileGid(layer, x, y);
            if (gid === 0) continue;
            const position = getTileWorldPosition(x, y, tileWidth, tileHeight);
            const tile = this.acquireTile();
            tile.clear();
            tile.rect(0, 0, tileWidth, tileHeight).fill(colorForGid(gid, tilesets, emptyColor));
            tile.position.set(position.x, position.y);
            chunk.addChild(tile);
          }
        }
        this.chunks.push(chunk);
        this.addChild(chunk);
      }
    }
  }

  setVisibleRange(range: VisibleTileRange): VisibleTileRange {
    for (const chunk of this.chunks) {
      const match = /chunk:[^:]+:(\d+):(\d+)$/.exec(chunk.label);
      const chunkX = match ? Number(match[1]) : 0;
      const chunkY = match ? Number(match[2]) : 0;
      const bounds = getChunkBounds(
        chunkX,
        chunkY,
        this.chunkTiles,
        this.layer.width,
        this.layer.height,
      );
      chunk.visible = bounds !== undefined && chunkIntersectsRange(bounds, range);
    }
    return range;
  }

  updateForCamera(
    cameraX: number,
    cameraY: number,
    viewportWidth: number,
    viewportHeight: number,
  ): VisibleTileRange {
    const range = getVisibleTileRange(
      cameraX,
      cameraY,
      viewportWidth,
      viewportHeight,
      this.tileWidth,
      this.tileHeight,
      this.layer.width,
      this.layer.height,
    );
    return this.setVisibleRange(range);
  }

  /** Release pooled tile graphics back to the injected pool, if any. */
  releaseTiles(): void {
    if (!this.tilePool) return;
    for (const chunk of this.chunks) {
      for (const child of [...chunk.children]) {
        if (child instanceof Graphics && this.pooledTiles.has(child)) {
          chunk.removeChild(child);
          this.tilePool.release(child);
          this.pooledTiles.delete(child);
        }
      }
    }
  }

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    this.releaseTiles();
    super.destroy(options);
  }

  private acquireTile(): Graphics {
    const pooled = this.tilePool?.acquire();
    if (pooled) {
      this.pooledTiles.add(pooled);
      return pooled;
    }
    return new Graphics();
  }
}

/** Provisional placeholder tile colours by GID offset; final palettes are undecided (DESIGN.md). */
export const PLACEHOLDER_TILE_PALETTE = [0x66845a, 0x7a7353, 0x586d78, 0x75616f] as const;

function colorForGid(
  gid: number,
  tilesets: readonly TiledTilesetReference[],
  fallback: number,
): number {
  const tileset = [...tilesets].reverse().find((candidate) => candidate.firstGid <= gid);
  if (!tileset) return fallback;
  const tileId = gid - tileset.firstGid;
  return PLACEHOLDER_TILE_PALETTE[tileId % PLACEHOLDER_TILE_PALETTE.length] ?? fallback;
}
