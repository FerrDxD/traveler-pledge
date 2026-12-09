import { describe, expect, it } from 'vitest';
import { parseTiledMap, TiledMapParseError } from '../../src/world/parseTiledMap';

function validMap(): unknown {
  return {
    type: 'map',
    orientation: 'orthogonal',
    renderorder: 'right-down',
    width: 2,
    height: 1,
    tilewidth: 16,
    tileheight: 16,
    infinite: false,
    tilesets: [{ firstgid: 1, source: 'terrain.tsj' }],
    layers: [
      {
        id: 1,
        name: 'ground',
        type: 'tilelayer',
        width: 2,
        height: 1,
        data: [1, 0],
      },
      {
        id: 2,
        name: 'objects',
        type: 'objectgroup',
        objects: [{ id: 7, name: 'start', type: 'spawn', x: 8, y: 8, width: 0, height: 0 }],
      },
    ],
  };
}

describe('parseTiledMap', () => {
  it('parses a finite orthogonal map and preserves layer payloads', () => {
    const map = parseTiledMap(validMap());

    expect(map).toMatchObject({
      orientation: 'orthogonal',
      renderOrder: 'right-down',
      width: 2,
      height: 1,
      tileWidth: 16,
      tileHeight: 16,
      tilesets: [{ firstGid: 1, source: 'terrain.tsj' }],
      layers: [
        { id: 1, name: 'ground', type: 'tilelayer', width: 2, height: 1, data: [1, 0] },
        {
          id: 2,
          name: 'objects',
          type: 'objectgroup',
          objects: [{ id: 7, name: 'start', type: 'spawn', x: 8, y: 8, width: 0, height: 0 }],
        },
      ],
    });
  });

  it('rejects missing and wrong-type fields with a path', () => {
    const missingHeight = validMap() as Record<string, unknown>;
    delete missingHeight.height;
    expect(() => parseTiledMap(missingHeight)).toThrow(/height/i);

    const wrongLayers = { ...(validMap() as object), layers: 'not an array' };
    expect(() => parseTiledMap(wrongLayers)).toThrow(/layers/i);
  });

  it('rejects invalid map and tile dimensions', () => {
    for (const width of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => parseTiledMap({ ...(validMap() as object), width })).toThrow(/width/i);
    }
    expect(() => parseTiledMap({ ...(validMap() as object), tilewidth: 0 })).toThrow(/tilewidth/i);
  });

  it('rejects unsupported orientation and infinite maps', () => {
    expect(() => parseTiledMap({ ...(validMap() as object), orientation: 'isometric' })).toThrow(
      /orientation/i,
    );

    expect(() => parseTiledMap({ ...(validMap() as object), infinite: true })).toThrow(/infinite/i);

    const chunkedMap = validMap() as { layers: Array<Record<string, unknown>> };
    chunkedMap.layers[0] = { ...chunkedMap.layers[0], chunks: [] };
    expect(() => parseTiledMap(chunkedMap)).toThrow(/chunk/i);
  });

  it('rejects malformed tile and object layer payloads with layer context', () => {
    const tileMap = validMap() as { layers: Array<Record<string, unknown>> };
    tileMap.layers[0] = { ...tileMap.layers[0], data: [1] };
    expect(() => parseTiledMap(tileMap)).toThrow(/ground.*data|data.*ground/i);

    const objectMap = validMap() as { layers: Array<Record<string, unknown>> };
    objectMap.layers[1] = { ...objectMap.layers[1], objects: 'invalid' };
    expect(() => parseTiledMap(objectMap)).toThrow(/objects.*objects|objects/i);
  });

  it('rejects invalid tileset firstgid and missing source/image metadata', () => {
    const invalidFirstGid = {
      ...(validMap() as object),
      tilesets: [{ firstgid: 0, source: 'terrain.tsj' }],
    };
    expect(() => parseTiledMap(invalidFirstGid)).toThrow(/tilesets.*firstgid|firstgid/i);

    const missingMetadata = { ...(validMap() as object), tilesets: [{ firstgid: 1 }] };
    expect(() => parseTiledMap(missingMetadata)).toThrow(/tilesets|source|image/i);
  });

  it('preserves image-collection tilesets', () => {
    const collection = {
      ...(validMap() as object),
      tilesets: [
        { firstgid: 1, tiles: [{ id: 0, image: 'flower.png', imagewidth: 8, imageheight: 8 }] },
      ],
    };

    expect(parseTiledMap(collection).tilesets).toEqual([
      {
        firstGid: 1,
        tiles: [{ id: 0, image: 'flower.png', imageWidth: 8, imageHeight: 8 }],
      },
    ]);
  });

  it('rejects duplicate tileset firstgid values', () => {
    const duplicateFirstGid = {
      ...(validMap() as object),
      tilesets: [
        { firstgid: 1, source: 'terrain.tsj' },
        { firstgid: 1, source: 'decor.tsj' },
      ],
    };

    expect(() => parseTiledMap(duplicateFirstGid)).toThrow(
      /firstgid.*duplicate|duplicate.*firstgid/i,
    );
  });

  it('exposes a specific error type for invalid map data', () => {
    try {
      parseTiledMap(null);
      expect.fail('expected invalid map error');
    } catch (error) {
      expect(error).toBeInstanceOf(TiledMapParseError);
    }
  });
});
