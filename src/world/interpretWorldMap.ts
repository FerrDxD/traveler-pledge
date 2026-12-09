import type {
  TiledMapData,
  TiledMapLayer,
  TiledObject,
  TiledObjectLayer,
  TiledTileLayer,
  TiledTilesetReference,
} from './parseTiledMap';

const LAYER_NAMES = ['ground', 'decor', 'collision', 'above', 'objects'] as const;
const OBJECT_TYPES = [
  'spawn',
  'door',
  'trigger',
  'enemy_spawn',
  'note',
  'campfire_spot',
  'chest',
] as const;

type WorldObjectType = (typeof OBJECT_TYPES)[number];
type PropertyValue = string | number | boolean;

export interface WorldObject {
  id: number;
  name?: string;
  objectType: WorldObjectType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  visible?: boolean;
  properties: Readonly<Record<string, PropertyValue>>;
  point?: boolean;
  polygon?: ReadonlyArray<{ x: number; y: number }>;
  polyline?: ReadonlyArray<{ x: number; y: number }>;
  ellipse?: boolean;
}

export interface WorldMapData {
  width: number;
  height: number;
  tileWidth: number;
  tileHeight: number;
  tilesets: TiledTilesetReference[];
  ground: TiledTileLayer;
  decor?: TiledTileLayer;
  collision?: TiledTileLayer;
  above?: TiledTileLayer;
  objects: WorldObject[];
}

export class WorldMapParseError extends Error {
  constructor(message: string) {
    super(`World map: ${message}`);
    this.name = 'WorldMapParseError';
  }
}

function fail(path: string, message: string): never {
  throw new WorldMapParseError(`${path}: ${message}`);
}

function isTileLayer(layer: TiledMapLayer): layer is TiledTileLayer {
  return layer.type === 'tilelayer';
}

function getLayer(
  map: TiledMapData,
  name: (typeof LAYER_NAMES)[number],
): TiledTileLayer | TiledObjectLayer | undefined {
  const matches = map.layers.filter((layer) => layer.name === name);
  if (matches.length > 1) fail(`layers.${name}`, 'duplicate layer name');
  const layer = matches[0];
  if (layer && name === 'objects' && layer.type !== 'objectgroup') {
    fail(`layers.${name}`, 'expected an object layer');
  }
  if (layer && name !== 'objects' && !isTileLayer(layer)) {
    fail(`layers.${name}`, 'expected a tile layer');
  }
  return layer;
}

function propertyValue(record: Record<string, unknown>, path: string): PropertyValue {
  const name = record.name;
  const type = record.type;
  const value = record.value;
  if (typeof name !== 'string' || name.trim() === '') fail(path, 'property name must be non-empty');
  if (type === 'string' && typeof value === 'string') return value;
  if (type === 'bool' && typeof value === 'boolean') return value;
  if ((type === 'int' || type === 'float') && typeof value === 'number' && Number.isFinite(value)) {
    if (type === 'int' && !Number.isInteger(value))
      fail(path, 'int property value must be an integer');
    return value;
  }
  fail(path, `unsupported or invalid property type/value for "${name}"`);
}

function readProperties(object: TiledObject, path: string): Record<string, PropertyValue> {
  const properties: Record<string, PropertyValue> = Object.create(null) as Record<
    string,
    PropertyValue
  >;
  const raw = object.properties;
  if (raw !== undefined && !Array.isArray(raw)) {
    fail(`${path}.properties`, 'expected an array of property records');
  }
  for (const [index, entry] of (raw ?? []).entries()) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      fail(`${path}.properties.${index}`, 'expected a property record');
    }
    const record = entry as Record<string, unknown>;
    const name = record.name;
    const value = propertyValue(record, `${path}.properties.${index}`);
    if (Object.hasOwn(properties, name as string)) {
      fail(`${path}.properties.${index}`, `duplicate property "${String(name)}"`);
    }
    properties[name as string] = value;
  }
  return properties;
}

function requiredString(
  properties: Record<string, PropertyValue>,
  key: string,
  path: string,
): string {
  const value = properties[key];
  if (typeof value !== 'string' || value.trim() === '')
    fail(`${path}.properties.${key}`, 'required non-empty string');
  return value;
}

function validateObject(object: TiledObject, index: number): WorldObject {
  const path = `layers.objects.objects.${index}${object.name ? ` (${object.name})` : ` (id ${object.id})`}`;
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    if (
      !Number.isFinite(object[key]) ||
      ((key === 'width' || key === 'height') && object[key] < 0)
    ) {
      fail(`${path}.${key}`, 'must be finite and dimensions cannot be negative');
    }
  }
  if (object.point !== undefined && typeof object.point !== 'boolean') {
    fail(`${path}.point`, 'must be boolean');
  }
  for (const key of ['polygon', 'polyline'] as const) {
    const shape = object[key];
    if (shape !== undefined) {
      const minimumPoints = key === 'polygon' ? 3 : 2;
      if (!Array.isArray(shape) || shape.length < minimumPoints) {
        fail(`${path}.${key}`, `must contain at least ${minimumPoints} points`);
      }
      shape.forEach((point, pointIndex) => {
        if (
          typeof point !== 'object' ||
          point === null ||
          typeof (point as { x?: unknown }).x !== 'number' ||
          !Number.isFinite((point as { x: number }).x) ||
          typeof (point as { y?: unknown }).y !== 'number' ||
          !Number.isFinite((point as { y: number }).y)
        ) {
          fail(`${path}.${key}.${pointIndex}`, 'point coordinates must be finite numbers');
        }
      });
    }
  }
  if (object.ellipse !== undefined && typeof object.ellipse !== 'boolean') {
    fail(`${path}.ellipse`, 'must be boolean');
  }
  const candidateType =
    typeof object.class === 'string' && object.class.trim() !== ''
      ? object.class.trim()
      : typeof object.type === 'string'
        ? object.type.trim()
        : '';
  if (!OBJECT_TYPES.some((type) => type === candidateType)) {
    fail(`${path}.type`, `unsupported or missing object type "${candidateType}"`);
  }
  const objectType = candidateType as WorldObjectType;
  const properties = readProperties(object, path);
  if (objectType === 'spawn') requiredString(properties, 'id', path);
  if (objectType === 'door') {
    requiredString(properties, 'toArea', path);
    requiredString(properties, 'toSpawn', path);
  }
  if (objectType === 'trigger') requiredString(properties, 'event', path);
  if (objectType === 'enemy_spawn') {
    requiredString(properties, 'enemyId', path);
    if (properties.respawn !== undefined && typeof properties.respawn !== 'boolean') {
      fail(`${path}.properties.respawn`, 'must be boolean');
    }
  }
  if (objectType === 'note') requiredString(properties, 'noteId', path);
  if (objectType === 'chest') requiredString(properties, 'lootTable', path);

  return {
    id: object.id,
    ...(object.name === undefined ? {} : { name: object.name }),
    objectType,
    x: object.x,
    y: object.y,
    width: object.width,
    height: object.height,
    ...(object.rotation === undefined ? {} : { rotation: object.rotation }),
    ...(object.visible === undefined ? {} : { visible: object.visible }),
    ...(object.point === undefined ? {} : { point: object.point }),
    ...(object.polygon === undefined
      ? {}
      : { polygon: object.polygon.map(({ x, y }) => ({ x, y })) }),
    ...(object.polyline === undefined
      ? {}
      : { polyline: object.polyline.map(({ x, y }) => ({ x, y })) }),
    ...(object.ellipse === undefined ? {} : { ellipse: object.ellipse }),
    properties,
  };
}

export function interpretWorldMap(map: TiledMapData): WorldMapData {
  for (const layer of map.layers) {
    if (!LAYER_NAMES.some((name) => name === layer.name)) {
      fail(`layers.${layer.name}`, 'unknown layer name');
    }
  }

  const ground = getLayer(map, 'ground');
  if (!ground) fail('layers.ground', 'required layer is missing');
  const objectsLayer = getLayer(map, 'objects');
  if (!objectsLayer) fail('layers.objects', 'required layer is missing');

  const decor = getLayer(map, 'decor');
  const collision = getLayer(map, 'collision');
  const above = getLayer(map, 'above');
  const objects = (objectsLayer as TiledObjectLayer).objects.map(validateObject);
  const spawnIds = new Set<string>();
  for (const [index, object] of objects.entries()) {
    if (object.objectType !== 'spawn') continue;
    const spawnId = object.properties.id as string;
    if (spawnIds.has(spawnId)) {
      fail(`layers.objects.objects.${index}.properties.id`, `duplicate spawn id "${spawnId}"`);
    }
    spawnIds.add(spawnId);
  }

  return {
    width: map.width,
    height: map.height,
    tileWidth: map.tileWidth,
    tileHeight: map.tileHeight,
    tilesets: structuredClone(map.tilesets),
    ground: structuredClone(ground as TiledTileLayer),
    ...(decor === undefined ? {} : { decor: structuredClone(decor as TiledTileLayer) }),
    ...(collision === undefined ? {} : { collision: structuredClone(collision as TiledTileLayer) }),
    ...(above === undefined ? {} : { above: structuredClone(above as TiledTileLayer) }),
    objects,
  };
}
