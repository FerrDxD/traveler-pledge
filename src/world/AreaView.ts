// Render tile layer: tile statis di-bake per chunk (16x16 tile) agar efisien dan mudah dilepas.
import { Container, Rectangle, Sprite, Texture, type Renderer } from 'pixi.js';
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

  const baked: Texture[] = [];
  const root = new Container();
  const ground = new Container();
  const above = new Container();
  root.addChild(ground, above);

  const chunksX = Math.ceil(map.width / CHUNK_TILES);
  const chunksY = Math.ceil(map.height / CHUNK_TILES);

  const buildLayer = (data: number[]): Container => {
    const layer = new Container();
    for (let cy = 0; cy < chunksY; cy++) {
      for (let cx = 0; cx < chunksX; cx++) {
        const x0 = cx * CHUNK_TILES;
        const y0 = cy * CHUNK_TILES;
        const x1 = Math.min(map.width, x0 + CHUNK_TILES);
        const y1 = Math.min(map.height, y0 + CHUNK_TILES);
        const content = new Container();
        let any = false;
        for (let ty = y0; ty < y1; ty++) {
          for (let tx = x0; tx < x1; tx++) {
            const gid = data[ty * map.width + tx] ?? 0;
            if (gid <= 0) continue;
            const tex = tileTextures[gid - 1];
            if (!tex) continue;
            const spr = new Sprite(tex);
            spr.position.set((tx - x0) * map.tileWidth, (ty - y0) * map.tileHeight);
            content.addChild(spr);
            any = true;
          }
        }
        if (!any) {
          content.destroy();
          continue;
        }
        const w = (x1 - x0) * map.tileWidth;
        const h = (y1 - y0) * map.tileHeight;
        try {
          const tex = renderer.generateTexture({
            target: content,
            frame: new Rectangle(0, 0, w, h),
            resolution: 1,
          });
          content.destroy({ children: true });
          baked.push(tex);
          const sprite = new Sprite(tex);
          sprite.position.set(x0 * map.tileWidth, y0 * map.tileHeight);
          layer.addChild(sprite);
        } catch {
          // cadangan: tampilkan tile langsung tanpa bake
          content.position.set(x0 * map.tileWidth, y0 * map.tileHeight);
          layer.addChild(content);
        }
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
      for (const tex of baked) {
        try {
          tex.destroy(true);
        } catch {
          // abaikan
        }
      }
      baked.length = 0;
      if (root.parent) root.parent.removeChild(root);
      root.destroy({ children: true });
    },
  };
}
