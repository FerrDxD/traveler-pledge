import { describe, expect, it } from 'vitest';
import { interpretWorldMap, WorldMapParseError } from '../../src/world/interpretWorldMap';
import type { TiledMapData, TiledMapLayer, TiledObject } from '../../src/world/parseTiledMap';

function tileLayer(id: number, name: string): TiledMapLayer {
  return { id, name, type: 'tilelayer', width: 2, height: 1, data: [1, 0] };
}

function object(
  id: number,
  type: string,
  properties: unknown[] = [],
  overrides: Partial<TiledObject> = {},
): TiledObject {
  return {
    id,
    name: `${type}-${id}`,
    type,
    x: id * 16,
    y: 8,
    width: 0,
    height: 0,
    properties,
    ...overrides,
  };
}

function objectLayer(objects: TiledObject[]): TiledMapLayer {
  return { id: 5, name: 'objects', type: 'objectgroup', objects };
}

function validMap(
  layers: TiledMapLayer[] = [tileLayer(1, 'ground'), objectLayer([])],
): TiledMapData {
  return {
    orientation: 'orthogonal',
    renderOrder: 'right-down',
    width: 2,
    height: 1,
    tileWidth: 16,
    tileHeight: 16,
    tilesets: [{ firstGid: 1, source: 'terrain.tsj' }],
    layers,
  };
}

describe('interpretWorldMap', () => {
  it('maps required and optional layers by name and preserves tile data', () => {
    const input = validMap([
      tileLayer(1, 'ground'),
      tileLayer(2, 'decor'),
      tileLayer(3, 'collision'),
      tileLayer(4, 'above'),
      objectLayer([object(7, 'spawn', [{ name: 'id', type: 'string', value: 'start' }])]),
    ]);

    const worldMap = interpretWorldMap(input);

    expect(worldMap).toMatchObject({
      width: 2,
      height: 1,
      tileWidth: 16,
      tileHeight: 16,
      tilesets: [{ firstGid: 1, source: 'terrain.tsj' }],
      ground: { name: 'ground', data: [1, 0] },
      decor: { name: 'decor', data: [1, 0] },
      collision: { name: 'collision', data: [1, 0] },
      above: { name: 'above', data: [1, 0] },
      objects: [{ id: 7, objectType: 'spawn', properties: { id: 'start' } }],
    });

    const withoutOptionalLayers = interpretWorldMap(validMap());
    expect(withoutOptionalLayers.decor).toBeUndefined();
    expect(withoutOptionalLayers.collision).toBeUndefined();
    expect(withoutOptionalLayers.above).toBeUndefined();
  });

  it('rejects missing, duplicate, wrong-type, and unknown layers', () => {
    expect(() => interpretWorldMap(validMap([objectLayer([])]))).toThrow(/ground/i);
    expect(() =>
      interpretWorldMap(
        validMap([tileLayer(1, 'ground'), tileLayer(2, 'ground'), objectLayer([])]),
      ),
    ).toThrow(/ground/i);
    expect(() =>
      interpretWorldMap(validMap([objectLayer([]), objectLayer([]), tileLayer(1, 'ground')])),
    ).toThrow(/objects/i);
    expect(() =>
      interpretWorldMap(
        validMap([
          objectLayer([]),
          { ...tileLayer(1, 'collision'), type: 'objectgroup', objects: [] },
          tileLayer(2, 'ground'),
        ]),
      ),
    ).toThrow(/collision/i);
    expect(() =>
      interpretWorldMap(validMap([tileLayer(1, 'ground'), objectLayer([]), tileLayer(6, 'deocr')])),
    ).toThrow(/deocr/i);
  });

  it('normalizes custom properties and prefers class over type', () => {
    const worldMap = interpretWorldMap(
      validMap([
        tileLayer(1, 'ground'),
        objectLayer([
          object(
            7,
            'ignored-type',
            [
              { name: 'id', type: 'string', value: 'entry' },
              { name: 'enabled', type: 'bool', value: true },
              { name: 'count', type: 'int', value: 3 },
            ],
            { class: 'spawn' },
          ),
          object(8, 'note', [{ name: 'noteId', type: 'string', value: 'journal-1' }], {
            class: '',
          }),
        ]),
      ]),
    );

    expect(worldMap.objects).toMatchObject([
      { objectType: 'spawn', properties: { id: 'entry', enabled: true, count: 3 } },
      { objectType: 'note', properties: { noteId: 'journal-1' } },
    ]);
  });

  it('rejects malformed, duplicate, and unsupported properties with object context', () => {
    expect(() =>
      interpretWorldMap(
        validMap([
          tileLayer(1, 'ground'),
          objectLayer([object(7, 'spawn', [{ name: 'id', type: 'string', value: '' }])]),
        ]),
      ),
    ).toThrow(/objects.*spawn.*id|spawn.*id/i);
    expect(() =>
      interpretWorldMap(
        validMap([
          tileLayer(1, 'ground'),
          objectLayer([
            object(7, 'spawn', [
              { name: 'id', type: 'string', value: 'one' },
              { name: 'id', type: 'string', value: 'two' },
            ]),
          ]),
        ]),
      ),
    ).toThrow(/duplicate.*id|id.*duplicate/i);
    expect(() =>
      interpretWorldMap(validMap([tileLayer(1, 'ground'), objectLayer([object(7, 'mystery')])])),
    ).toThrow(/mystery|type/i);
    expect(() =>
      interpretWorldMap(
        validMap([tileLayer(1, 'ground'), objectLayer([object(7, '', [], { class: '' })])]),
      ),
    ).toThrow(/objects|type|class/i);
    expect(() =>
      interpretWorldMap(
        validMap([
          tileLayer(1, 'ground'),
          objectLayer([
            object(7, 'spawn', [
              { name: 'id', type: 'string', value: 'start' },
              { name: 'bad', type: 'color', value: '#fff' },
            ]),
          ]),
        ]),
      ),
    ).toThrow(/bad|property/i);
  });

  it('rejects a malformed properties container with object context', () => {
    const malformedObject = object(7, 'campfire_spot', [], { properties: {} as unknown[] });
    expect(() =>
      interpretWorldMap(validMap([tileLayer(1, 'ground'), objectLayer([malformedObject])])),
    ).toThrow(/objects.*campfire-spot.*properties|properties/i);
  });

  it('does not share mutable layer or tileset data with the input', () => {
    const input = validMap([
      tileLayer(1, 'ground'),
      objectLayer([object(7, 'spawn', [{ name: 'id', type: 'string', value: 'entry' }])]),
    ]);
    const worldMap = interpretWorldMap(input);

    worldMap.ground.data[0] = 99;
    worldMap.tilesets[0]!.firstGid = 42;
    expect((input.layers[0] as TiledMapLayer & { data: number[] }).data[0]).toBe(1);
    expect(input.tilesets[0]!.firstGid).toBe(1);
  });

  it('preserves object shape geometry', () => {
    const polygon = [
      { x: 0, y: 0 },
      { x: 8, y: 0 },
      { x: 4, y: 8 },
    ];
    const input = validMap([
      tileLayer(1, 'ground'),
      objectLayer([object(7, 'campfire_spot', [], { polygon })]),
    ]);

    expect(interpretWorldMap(input).objects[0]!.polygon).toEqual(polygon);
  });

  it('requires at least three polygon points and two polyline points', () => {
    const tooSmallPolygon = object(7, 'campfire_spot', [], {
      polygon: [
        { x: 0, y: 0 },
        { x: 8, y: 0 },
      ],
    });
    expect(() =>
      interpretWorldMap(validMap([tileLayer(1, 'ground'), objectLayer([tooSmallPolygon])])),
    ).toThrow(/polygon.*at least 3 points/i);

    const validPolyline = object(8, 'campfire_spot', [], {
      polyline: [
        { x: 0, y: 0 },
        { x: 8, y: 0 },
      ],
    });
    expect(() =>
      interpretWorldMap(validMap([tileLayer(1, 'ground'), objectLayer([validPolyline])])),
    ).not.toThrow();
  });

  it('preserves a custom property named __proto__ as data', () => {
    const input = validMap([
      tileLayer(1, 'ground'),
      objectLayer([
        object(7, 'spawn', [
          { name: 'id', type: 'string', value: 'entry' },
          { name: '__proto__', type: 'string', value: 'literal-property' },
        ]),
      ]),
    ]);

    const properties = interpretWorldMap(input).objects[0]!.properties;
    expect(Object.hasOwn(properties, '__proto__')).toBe(true);
    expect(properties['__proto__']).toBe('literal-property');
  });

  it('validates required properties for all documented object kinds', () => {
    const objects = [
      object(1, 'spawn', [{ name: 'id', type: 'string', value: 'entry' }]),
      object(2, 'door', [
        { name: 'toArea', type: 'string', value: 'cave' },
        { name: 'toSpawn', type: 'string', value: 'from-forest' },
      ]),
      object(3, 'trigger', [{ name: 'event', type: 'string', value: 'portal-open' }]),
      object(4, 'enemy_spawn', [
        { name: 'enemyId', type: 'string', value: 'slime' },
        { name: 'respawn', type: 'bool', value: false },
      ]),
      object(5, 'note', [{ name: 'noteId', type: 'string', value: 'journal-1' }]),
      object(6, 'campfire_spot'),
      object(7, 'chest', [{ name: 'lootTable', type: 'string', value: 'small-cache' }]),
    ];
    expect(
      interpretWorldMap(validMap([tileLayer(1, 'ground'), objectLayer(objects)])).objects,
    ).toHaveLength(7);

    const missingRequiredCases = [
      ['spawn', 'id', []],
      ['door', 'toArea', [{ name: 'toSpawn', type: 'string', value: 'spawn' }]],
      ['door', 'toSpawn', [{ name: 'toArea', type: 'string', value: 'cave' }]],
      ['trigger', 'event', []],
      ['enemy_spawn', 'enemyId', []],
      ['note', 'noteId', []],
      ['chest', 'lootTable', []],
    ] as const;
    for (const [kind, property, properties] of missingRequiredCases) {
      const invalid = object(9, kind, [...properties]);
      expect(() =>
        interpretWorldMap(validMap([tileLayer(1, 'ground'), objectLayer([invalid])])),
      ).toThrow(new RegExp(property, 'i'));
    }

    const invalidRespawn = object(10, 'enemy_spawn', [
      { name: 'enemyId', type: 'string', value: 'slime' },
      { name: 'respawn', type: 'string', value: 'yes' },
    ]);
    expect(() =>
      interpretWorldMap(validMap([tileLayer(1, 'ground'), objectLayer([invalidRespawn])])),
    ).toThrow(/respawn/i);
  });

  it('rejects duplicate spawn ids and invalid object geometry', () => {
    const duplicateSpawns = [
      object(1, 'spawn', [{ name: 'id', type: 'string', value: 'entry' }]),
      object(2, 'spawn', [{ name: 'id', type: 'string', value: 'entry' }]),
    ];
    expect(() =>
      interpretWorldMap(validMap([tileLayer(1, 'ground'), objectLayer(duplicateSpawns)])),
    ).toThrow(/spawn.*entry|entry.*duplicate/i);

    const invalidGeometry = object(3, 'campfire_spot', [], { x: Number.NaN });
    expect(() =>
      interpretWorldMap(validMap([tileLayer(1, 'ground'), objectLayer([invalidGeometry])])),
    ).toThrow(/objects.*x|geometry|x/i);
  });

  it('exposes a specific error type for invalid world-map conventions', () => {
    try {
      interpretWorldMap(validMap([objectLayer([])]));
      expect.fail('expected invalid world-map error');
    } catch (error) {
      expect(error).toBeInstanceOf(WorldMapParseError);
    }
  });
});
