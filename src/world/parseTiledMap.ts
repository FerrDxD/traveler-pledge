import { z } from 'zod';

const positiveInt = z.number().int().positive();
const nonNegativeInt = z.number().int().nonnegative();
const finite = z.number().finite();
const nonEmptyString = z.string().min(1);

const TileLayerSchema = z.object({
  id: positiveInt,
  name: nonEmptyString,
  type: z.literal('tilelayer'),
  width: positiveInt,
  height: positiveInt,
  data: z.array(nonNegativeInt),
  chunks: z.array(z.unknown()).optional(),
});

const TiledObjectSchema = z
  .object({
    id: positiveInt,
    name: z.string().optional(),
    type: z.string().optional(),
    class: z.string().optional(),
    x: finite,
    y: finite,
    width: finite,
    height: finite,
    rotation: finite.optional(),
    visible: z.boolean().optional(),
    properties: z.array(z.unknown()).optional(),
  })
  .passthrough();

const ObjectLayerSchema = z.object({
  id: positiveInt,
  name: nonEmptyString,
  type: z.literal('objectgroup'),
  objects: z.array(TiledObjectSchema),
});

const LayerSchema = z.discriminatedUnion('type', [TileLayerSchema, ObjectLayerSchema]);

const CollectionTileSchema = z.object({
  id: nonNegativeInt,
  image: nonEmptyString,
  imagewidth: positiveInt,
  imageheight: positiveInt,
});

const TilesetSchema = z.object({
  firstgid: positiveInt,
  source: nonEmptyString.optional(),
  image: nonEmptyString.optional(),
  tiles: z.array(CollectionTileSchema).optional(),
});

const TiledMapSchema = z.object({
  type: z.literal('map'),
  orientation: z.literal('orthogonal'),
  renderorder: z.enum(['right-down', 'right-up', 'left-down', 'left-up']),
  width: positiveInt,
  height: positiveInt,
  tilewidth: positiveInt,
  tileheight: positiveInt,
  infinite: z.literal(false),
  tilesets: z.array(TilesetSchema),
  layers: z.array(LayerSchema),
});

export interface TiledTilesetReference {
  firstGid: number;
  source?: string;
  image?: string;
  tiles?: Array<{ id: number; image: string; imageWidth: number; imageHeight: number }>;
}

export interface TiledTileLayer {
  id: number;
  name: string;
  type: 'tilelayer';
  width: number;
  height: number;
  data: number[];
}

export interface TiledObject {
  id: number;
  name?: string;
  type?: string;
  class?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  visible?: boolean;
  properties?: unknown[];
  point?: boolean;
  polygon?: Array<{ x: number; y: number }>;
  polyline?: Array<{ x: number; y: number }>;
  ellipse?: boolean;
  [key: string]: unknown;
}

export interface TiledObjectLayer {
  id: number;
  name: string;
  type: 'objectgroup';
  objects: TiledObject[];
}

export type TiledMapLayer = TiledTileLayer | TiledObjectLayer;

export interface TiledMapData {
  orientation: 'orthogonal';
  renderOrder: 'right-down' | 'right-up' | 'left-down' | 'left-up';
  width: number;
  height: number;
  tileWidth: number;
  tileHeight: number;
  tilesets: TiledTilesetReference[];
  layers: TiledMapLayer[];
}

export class TiledMapParseError extends Error {
  constructor(message: string) {
    super(`Tiled map: ${message}`);
    this.name = 'TiledMapParseError';
  }
}

export function parseTiledMap(input: unknown): TiledMapData {
  const result = TiledMapSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue?.path.map(String).join('.') || 'map';
    throw new TiledMapParseError(`${path}: ${issue?.message ?? 'invalid map data'}`);
  }

  const map = result.data;
  const firstGids = new Set<number>();
  for (const [index, tileset] of map.tilesets.entries()) {
    const tilesetPath = `tilesets.${index}`;
    if (firstGids.has(tileset.firstgid)) {
      throw new TiledMapParseError(
        `${tilesetPath}.firstgid: duplicate firstgid ${tileset.firstgid}`,
      );
    }
    firstGids.add(tileset.firstgid);

    const referenceKinds =
      Number(tileset.source !== undefined) + Number(tileset.image !== undefined);
    const isImageCollection = tileset.tiles !== undefined;
    if (
      (referenceKinds === 1 && isImageCollection) ||
      (referenceKinds === 0 && !isImageCollection)
    ) {
      throw new TiledMapParseError(
        `${tilesetPath}: specify either one of source/image, or an image-collection tiles array`,
      );
    }
    const tileIds = new Set<number>();
    for (const [tileIndex, tile] of (tileset.tiles ?? []).entries()) {
      if (tileIds.has(tile.id)) {
        throw new TiledMapParseError(
          `${tilesetPath}.tiles.${tileIndex}.id: duplicate tile id ${tile.id}`,
        );
      }
      tileIds.add(tile.id);
    }
  }
  const layerIds = new Set<number>();
  for (const [index, layer] of map.layers.entries()) {
    const layerPath = `layers.${index} (${layer.name})`;
    if (layerIds.has(layer.id)) {
      throw new TiledMapParseError(`${layerPath}.id: duplicate layer id ${layer.id}`);
    }
    layerIds.add(layer.id);

    if (layer.type === 'tilelayer') {
      if (layer.chunks) {
        throw new TiledMapParseError(`${layerPath}.chunks: chunked layers are not supported`);
      }
      if (layer.width !== map.width || layer.height !== map.height) {
        throw new TiledMapParseError(
          `${layerPath}: dimensions must match map dimensions ${map.width}x${map.height}`,
        );
      }
      if (layer.data.length !== layer.width * layer.height) {
        throw new TiledMapParseError(
          `${layerPath}.data: expected ${layer.width * layer.height} tile ids, received ${layer.data.length}`,
        );
      }
    }
  }

  return {
    orientation: map.orientation,
    renderOrder: map.renderorder,
    width: map.width,
    height: map.height,
    tileWidth: map.tilewidth,
    tileHeight: map.tileheight,
    tilesets: map.tilesets.map(({ firstgid, source, image, tiles }) => ({
      firstGid: firstgid,
      ...(source === undefined ? {} : { source }),
      ...(image === undefined ? {} : { image }),
      ...(tiles === undefined
        ? {}
        : {
            tiles: tiles.map(({ id, image, imagewidth, imageheight }) => ({
              id,
              image,
              imageWidth: imagewidth,
              imageHeight: imageheight,
            })),
          }),
    })),
    layers: map.layers.map((layer) =>
      layer.type === 'tilelayer'
        ? {
            id: layer.id,
            name: layer.name,
            type: layer.type,
            width: layer.width,
            height: layer.height,
            data: layer.data,
          }
        : {
            id: layer.id,
            name: layer.name,
            type: layer.type,
            objects: layer.objects,
          },
    ),
  };
}
