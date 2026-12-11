import { Container, Graphics } from 'pixi.js';
import { ObjectPool } from '../utils/ObjectPool';
import type { WorldMapData } from './interpretWorldMap';
import { TileLayerView, type VisibleTileRange } from './TileLayerView';

export class WorldView extends Container {
  readonly groundLayer = new Container();
  readonly decorLayer = new Container();
  readonly entityLayer = new Container();
  readonly aboveLayer = new Container();
  readonly groundTiles: TileLayerView;
  readonly decorTiles?: TileLayerView;
  readonly aboveTiles?: TileLayerView;
  private readonly tilePool = new ObjectPool<Graphics>(() => new Graphics(), {
    maxSize: 4096,
    reset: (tile) => tile.clear(),
  });

  constructor(map: WorldMapData) {
    super();
    this.label = 'world-view';
    this.groundLayer.label = 'ground-layer';
    this.decorLayer.label = 'decor-layer';
    this.entityLayer.label = 'entity-layer';
    this.aboveLayer.label = 'above-layer';
    this.addChild(this.groundLayer, this.decorLayer, this.entityLayer, this.aboveLayer);

    this.groundTiles = new TileLayerView(
      map.ground,
      map.tileWidth,
      map.tileHeight,
      map.tilesets,
      0x66845a,
      8,
      this.tilePool,
    );
    this.groundLayer.addChild(this.groundTiles);
    if (map.decor) {
      this.decorTiles = new TileLayerView(
        map.decor,
        map.tileWidth,
        map.tileHeight,
        map.tilesets,
        0x7a7353,
        8,
        this.tilePool,
      );
      this.decorLayer.addChild(this.decorTiles);
    }
    if (map.above) {
      this.aboveTiles = new TileLayerView(
        map.above,
        map.tileWidth,
        map.tileHeight,
        map.tilesets,
        0x75616f,
        8,
        this.tilePool,
      );
      this.aboveLayer.addChild(this.aboveTiles);
    }
  }

  setVisibleTileRange(range: VisibleTileRange): void {
    this.groundTiles.setVisibleRange(range);
    this.decorTiles?.setVisibleRange(range);
    this.aboveTiles?.setVisibleRange(range);
  }

  updateCulling(
    cameraX: number,
    cameraY: number,
    viewportWidth: number,
    viewportHeight: number,
  ): VisibleTileRange {
    const range = this.groundTiles.updateForCamera(cameraX, cameraY, viewportWidth, viewportHeight);
    this.decorTiles?.setVisibleRange(range);
    this.aboveTiles?.setVisibleRange(range);
    return range;
  }
}
