import { Container } from 'pixi.js';
import type { WorldMapData } from './interpretWorldMap';
import { TileLayerView } from './TileLayerView';

export class WorldView extends Container {
  readonly groundLayer = new Container();
  readonly decorLayer = new Container();
  readonly entityLayer = new Container();
  readonly aboveLayer = new Container();

  constructor(map: WorldMapData) {
    super();
    this.label = 'world-view';
    this.groundLayer.label = 'ground-layer';
    this.decorLayer.label = 'decor-layer';
    this.entityLayer.label = 'entity-layer';
    this.aboveLayer.label = 'above-layer';
    this.addChild(this.groundLayer, this.decorLayer, this.entityLayer, this.aboveLayer);

    this.groundLayer.addChild(
      new TileLayerView(map.ground, map.tileWidth, map.tileHeight, map.tilesets, 0x66845a),
    );
    if (map.decor) {
      this.decorLayer.addChild(
        new TileLayerView(map.decor, map.tileWidth, map.tileHeight, map.tilesets, 0x7a7353),
      );
    }
    if (map.above) {
      this.aboveLayer.addChild(
        new TileLayerView(map.above, map.tileWidth, map.tileHeight, map.tilesets, 0x75616f),
      );
    }
  }
}
