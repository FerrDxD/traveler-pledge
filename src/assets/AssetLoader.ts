// Pemuatan aset: atlas sprite dan peta .tmj per area (lazy).
import { Assets, Rectangle, Spritesheet, Texture, type Texture as PixiTexture } from 'pixi.js';
import { parseTiledMap, type TiledMapData } from '@/world/TiledMap';

export class AssetLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AssetLoadError';
  }
}

function assetUrl(rel: string): string {
  return `${import.meta.env.BASE_URL}${rel}`;
}

export class AssetLoader {
  private sheets = new Map<string, Spritesheet>();
  private textures = new Map<string, PixiTexture>();
  private tileCache = new Map<string, Texture>();

  async loadSheets(names: string[]): Promise<void> {
    for (const name of names) {
      if (this.sheets.has(name)) continue;
      const url = assetUrl(`assets/sprites/${name}.json`);
      try {
        const sheet = (await Assets.load(url)) as Spritesheet;
        if (!sheet || !sheet.textures) throw new Error('spritesheet kosong');
        this.sheets.set(name, sheet);
      } catch (e) {
        throw new AssetLoadError(`Gagal memuat atlas ${name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  sheet(name: string): Spritesheet {
    const s = this.sheets.get(name);
    if (!s) throw new AssetLoadError(`Atlas belum dimuat: ${name}`);
    return s;
  }

  frame(sheetName: string, frameName: string): Texture {
    const s = this.sheet(sheetName);
    const t = s.textures[frameName];
    if (!t) throw new AssetLoadError(`Frame ${frameName} tidak ada di atlas ${sheetName}`);
    return t;
  }

  animationTextures(sheetName: string, animName: string): Texture[] {
    const s = this.sheet(sheetName);
    const frames = s.animations[animName];
    if (!frames || frames.length === 0) {
      const single = s.textures[animName];
      if (single) return [single];
      throw new AssetLoadError(`Animasi ${animName} tidak ada di atlas ${sheetName}`);
    }
    return frames.slice();
  }

  async loadTexture(rel: string): Promise<Texture> {
    const cached = this.textures.get(rel);
    if (cached) return cached;
    try {
      const tex = await Assets.load(assetUrl(rel));
      if (!tex) throw new Error('tekstur kosong');
      this.textures.set(rel, tex as Texture);
      return tex as Texture;
    } catch (e) {
      throw new AssetLoadError(`Gagal memuat tekstur ${rel}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /** Sub-tekstur 16x16 untuk tile indeks tertentu dari tileset area. */
  async tileTexture(theme: string, tileIndex: number): Promise<Texture> {
    const key = `${theme}:${tileIndex}`;
    const cached = this.tileCache.get(key);
    if (cached) return cached;
    const base = await this.loadTexture(`assets/tilesets/${theme}.png`);
    const tex = new Texture({
      source: base.source,
      frame: new Rectangle(tileIndex * 16, 0, 16, 16),
    });
    this.tileCache.set(key, tex);
    return tex;
  }

  async loadMap(areaId: string, mapRel: string): Promise<TiledMapData> {
    const url = assetUrl(mapRel);
    let res: Response;
    try {
      res = await fetch(url);
    } catch {
      throw new AssetLoadError(`Koneksi gagal saat memuat peta ${areaId}. Periksa koneksi internetmu.`);
    }
    if (!res.ok) throw new AssetLoadError(`Gagal memuat peta ${areaId} (HTTP ${res.status}).`);
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new AssetLoadError(`Peta ${areaId} rusak (bukan JSON yang valid).`);
    }
    const map = parseTiledMap(json, areaId);
    map.mapRel = mapRel;
    return map;
  }

  disposeTileset(theme: string): void {
    for (const [key, tex] of this.tileCache) {
      if (key.startsWith(`${theme}:`)) {
        tex.destroy(false);
        this.tileCache.delete(key);
      }
    }
  }
}
