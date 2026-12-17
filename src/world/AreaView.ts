// Render tile layer: tile statis di-bake per chunk (16x16 tile) agar efisien dan mudah dilepas.
import { Container, Sprite, Texture, type Renderer } from 'pixi.js';
import type { AssetLoader } from '@/assets/AssetLoader';
import type { TiledMapData } from './TiledMap';

export interface AreaView {
  ground: Container;
  above: Container;
  dispose(): void;
}

const CHUNK_TILES = 16;

export async function buildAreaView(map: TiledMapData, assets: AssetLoader, renderer: Renderer): Promise<AreaView> {
  const theme = map.theme;
  const base = await assets.loadTexture(`assets/tilesets/${theme}.png`);
  const tileTextures: Texture[] = [];
  const tileCount = Math.max(1, Math.floor(base.width / map.tileWidth));
  for (let i = 0; i < tileCount; i++) tileTextures.push(await assets.tileTexture(theme, i));

  const root = new Container();
  const ground = new Container();
  const above = new Container();
  root.addChild(ground, above);

  const chunksX = Math.ceil(map.width / CHUNK_TILES);
  const chunksY = Math.ceil(map.height / CHUNK_TILES);

  const buildLayer = (data: number[]): Container => {
    const layer = new Container();
    // render setiap tile secara individual (tidak bake) agar bisa di-toggle alpha
    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = 0; tx < map.width; tx++) {
        const gid = data[ty * map.width + tx] ?? 0;
        if (gid <= 0) continue;
        const tex = tileTextures[gid - 1];
        if (!tex) continue;
        const spr = new Sprite(tex);
        spr.position.set(tx * map.tileWidth, ty * map.tileHeight);
        // simpan metadata tile untuk transparansi
        (spr as Sprite & { tileTx?: number; tileTy?: number; isBuilding?: boolean }).tileTx = tx;
        (spr as Sprite & { tileTx?: number; tileTy?: number; isBuilding?: boolean }).tileTy = ty;
        // building tile: ground 16-22, 32-35, atau decor solid
        const g = data[ty * map.width + tx] ?? 0;
        if (g >= 16 && g <= 22 || g >= 32 && g <= 35) {
          (spr as Sprite & { isBuilding?: boolean }).isBuilding = true;
        }
        layer.addChild(spr);
      }
    }
    return layer;
  };

  ground.addChild(buildLayer(map.ground));
  ground.addChild(buildLayer(map.decor));
  above.addChild(buildLayer(map.above));

  return {
    ground,
    above,
    dispose(): void {
      if (root.parent) root.parent.removeChild(root);
      root.destroy({ children: true });
    },
  };
}
