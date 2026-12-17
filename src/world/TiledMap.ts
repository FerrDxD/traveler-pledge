// Parser Tiled .tmj ke struktur internal. Tanpa PixiJS.
export interface TiledObjectDef {
  id: number;
  name: string;
  type: string;
  /** koordinat dunia: titik tengah-bawah (kaki) objek */
  x: number;
  y: number;
  width: number;
  height: number;
  props: Record<string, string | number | boolean>;
}

export interface TiledMapData {
  areaId: string;
  mapRel: string;
  width: number;
  height: number;
  tileWidth: number;
  tileHeight: number;
  theme: string;
  ground: number[];
  decor: number[];
  collision: number[];
  above: number[];
  objects: TiledObjectDef[];
}

function asNumber(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function readProps(raw: unknown): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (Array.isArray(raw)) {
    for (const p of raw) {
      if (p && typeof p === 'object') {
        const rec = p as { name?: unknown; value?: unknown };
        if (typeof rec.name === 'string' && (typeof rec.value === 'string' || typeof rec.value === 'number' || typeof rec.value === 'boolean')) {
          out[rec.name] = rec.value;
        }
      }
    }
  }
  return out;
}

export function parseTiledMap(raw: unknown, areaId: string): TiledMapData {
  if (!raw || typeof raw !== 'object') throw new Error(`Peta ${areaId} tidak valid`);
  const m = raw as Record<string, unknown>;
  const width = asNumber(m.width);
  const height = asNumber(m.height);
  const tileWidth = asNumber(m.tilewidth, 16);
  const tileHeight = asNumber(m.tileheight, 16);
  if (width <= 0 || height <= 0) throw new Error(`Peta ${areaId} tidak punya ukuran`);

  const tilesets = Array.isArray(m.tilesets) ? m.tilesets : [];
  const firstTs = tilesets[0] as { image?: unknown; name?: unknown } | undefined;
  const image = typeof firstTs?.image === 'string' ? firstTs.image : '';
  let theme = 'guild';
  const imgMatch = /([a-z0-9_]+)\.png$/i.exec(image);
  if (imgMatch?.[1]) theme = imgMatch[1];

  const layers = Array.isArray(m.layers) ? m.layers : [];
  const tileLayer = (name: string): number[] => {
    const layer = layers.find((l) => l && typeof l === 'object' && (l as { name?: string }).name === name) as
      | { data?: unknown }
      | undefined;
    const data = Array.isArray(layer?.data) ? (layer.data as unknown[]) : [];
    const out = new Array<number>(width * height).fill(0);
    for (let i = 0; i < Math.min(out.length, data.length); i++) out[i] = asNumber(data[i], 0);
    return out;
  };

  const objects: TiledObjectDef[] = [];
  const objLayer = layers.find(
    (l) => l && typeof l === 'object' && (l as { type?: string }).type === 'objectgroup',
  ) as { objects?: unknown[] } | undefined;
  if (Array.isArray(objLayer?.objects)) {
    for (const o of objLayer.objects) {
      if (!o || typeof o !== 'object') continue;
      const rec = o as Record<string, unknown>;
      const props = readProps(rec.properties);
      // gabungkan properti langsung (gaya Tiled class) bila ada
      for (const key of ['toArea', 'toSpawn', 'enemyId', 'respawn', 'noteId', 'id', 'lootKind', 'lootId', 'lootQty', 'npcId', 'dialogId', 'sprite', 'name', 'event', 'text', 'w', 'h', 'requires', 'tiles']) {
        if (rec[key] !== undefined && props[key] === undefined) {
          if (typeof rec[key] === 'string' || typeof rec[key] === 'number' || typeof rec[key] === 'boolean') {
            props[key] = rec[key] as string | number | boolean;
          }
        }
      }
      objects.push({
        id: asNumber(rec.id),
        name: typeof rec.name === 'string' ? rec.name : '',
        type: typeof rec.type === 'string' ? rec.type : typeof rec.class === 'string' ? rec.class : '',
        x: asNumber(rec.x) + asNumber(rec.width) / 2,
        y: asNumber(rec.y) + asNumber(rec.height),
        width: asNumber(rec.width, 16),
        height: asNumber(rec.height, 16),
        props,
      });
    }
  }

  return {
    areaId,
    mapRel: '',
    width,
    height,
    tileWidth,
    tileHeight,
    theme,
    ground: tileLayer('ground'),
    decor: tileLayer('decor'),
    collision: tileLayer('collision'),
    above: tileLayer('above'),
    objects,
  };
}
