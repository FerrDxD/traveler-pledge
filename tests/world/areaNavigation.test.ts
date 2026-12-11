import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import {
  findDoorAtPosition,
  findDoorOverlappingRect,
  findSpawn,
} from '../../src/world/AreaManager';
import { interpretWorldMap, type WorldMapData } from '../../src/world/interpretWorldMap';
import { parseTiledMap } from '../../src/world/parseTiledMap';
import { TileCollisionGrid } from '../../src/world/TileCollisionGrid';

// Provisional player collider from createPlayer (10x8 at offset 3,16).
const COLLIDER = { width: 10, height: 8, offsetX: 3, offsetY: 16 };
const STEP = 4;

async function loadAreaMaps(): Promise<Map<string, WorldMapData>> {
  const maps = new Map<string, WorldMapData>();
  for (const area of loadContent().areas()) {
    const raw = JSON.parse(
      await readFile(join(process.cwd(), 'public', area.map), 'utf8'),
    ) as unknown;
    maps.set(area.id, interpretWorldMap(parseTiledMap(raw)));
  }
  return maps;
}

function gridFor(map: WorldMapData): TileCollisionGrid {
  return new TileCollisionGrid(
    map.width,
    map.height,
    map.tileWidth,
    map.tileHeight,
    map.collision?.data ?? [],
  );
}

function footprintFree(grid: TileCollisionGrid, x: number, y: number): boolean {
  return !grid.intersectsSolid({
    x: x + COLLIDER.offsetX,
    y: y + COLLIDER.offsetY,
    width: COLLIDER.width,
    height: COLLIDER.height,
  });
}

interface NavState {
  areaId: string;
  x: number;
  y: number;
}

function doorAt(map: WorldMapData, x: number, y: number) {
  return (
    findDoorOverlappingRect(map, {
      x: x + COLLIDER.offsetX,
      y: y + COLLIDER.offsetY,
      width: COLLIDER.width,
      height: COLLIDER.height,
    }) ?? findDoorAtPosition(map, x + 8, y + 12)
  );
}

/** BFS over 4px transform positions using the real player footprint; optionally follows doors between areas. */
function explore(
  maps: ReadonlyMap<string, WorldMapData>,
  startAreaId: string,
  startSpawnId: string,
  followDoors: boolean,
): { visited: Map<string, Set<string>>; doorsUsed: Set<string> } {
  const startMap = maps.get(startAreaId)!;
  const startSpawn = findSpawn(startMap, startSpawnId)!;
  const visited = new Map<string, Set<string>>();
  const doorsUsed = new Set<string>();
  const key = (state: NavState) => `${state.x},${state.y}`;
  const seen = (state: NavState) => visited.get(state.areaId)?.has(key(state)) ?? false;
  const mark = (state: NavState) => {
    const set = visited.get(state.areaId) ?? new Set<string>();
    set.add(key(state));
    visited.set(state.areaId, set);
  };

  const queue: NavState[] = [{ areaId: startAreaId, x: startSpawn.x, y: startSpawn.y }];
  mark(queue[0]!);
  while (queue.length > 0) {
    const state = queue.shift()!;
    const map = maps.get(state.areaId)!;
    const grid = gridFor(map);

    if (followDoors) {
      const door = doorAt(map, state.x, state.y);
      if (door) {
        const toArea = String(door.properties.toArea);
        const toSpawnId = String(door.properties.toSpawn);
        doorsUsed.add(`${state.areaId}->${toArea}`);
        const destinationSpawn = findSpawn(maps.get(toArea)!, toSpawnId)!;
        const next: NavState = { areaId: toArea, x: destinationSpawn.x, y: destinationSpawn.y };
        if (!seen(next)) {
          mark(next);
          queue.push(next);
        }
      }
    }

    for (const [dx, dy] of [
      [STEP, 0],
      [-STEP, 0],
      [0, STEP],
      [0, -STEP],
    ] as const) {
      const next: NavState = { areaId: state.areaId, x: state.x + dx, y: state.y + dy };
      if (seen(next)) continue;
      if (next.x < 0 || next.y < 0) continue;
      if (next.x + COLLIDER.offsetX + COLLIDER.width > map.width * map.tileWidth) continue;
      if (next.y + COLLIDER.offsetY + COLLIDER.height > map.height * map.tileHeight) continue;
      if (!footprintFree(grid, next.x, next.y)) continue;
      mark(next);
      queue.push(next);
    }
  }
  return { visited, doorsUsed };
}

function reachesObject(
  visited: Set<string>,
  object: { x: number; y: number; width: number; height: number },
): boolean {
  const w = Math.max(object.width, 16);
  const h = Math.max(object.height, 16);
  for (const entry of visited) {
    const [x, y] = entry.split(',').map(Number);
    const centerX = x! + 8;
    const centerY = y! + 12;
    if (
      centerX >= object.x &&
      centerX < object.x + w &&
      centerY >= object.y &&
      centerY < object.y + h
    ) {
      return true;
    }
  }
  return false;
}

describe('MVP area navigation validation', () => {
  it('reaches every area from the guild start by following doors', async () => {
    const maps = await loadAreaMaps();
    const { visited, doorsUsed } = explore(maps, 'area_guild', 'start', true);

    expect([...visited.keys()].sort()).toEqual(
      ['area_cave', 'area_demon_1', 'area_demon_2', 'area_forest', 'area_guild'].sort(),
    );
    expect(doorsUsed).toEqual(
      new Set([
        'area_guild->area_forest',
        'area_forest->area_guild',
        'area_forest->area_demon_1',
        'area_forest->area_cave',
        'area_demon_1->area_forest',
        'area_demon_1->area_demon_2',
        'area_demon_2->area_demon_1',
        'area_cave->area_forest',
      ]),
    );
  });

  it('makes every door reachable from every spawn in its own area', async () => {
    const maps = await loadAreaMaps();
    for (const [areaId, map] of maps) {
      const spawns = map.objects.filter((o) => o.objectType === 'spawn');
      const doors = map.objects.filter((o) => o.objectType === 'door');
      for (const spawn of spawns) {
        const spawnId = String(spawn.properties.id);
        const { visited } = explore(maps, areaId, spawnId, false);
        const areaVisited = visited.get(areaId)!;
        for (const door of doors) {
          expect(
            reachesObject(areaVisited, door),
            `${areaId} door at ${door.x},${door.y} reachable from spawn ${spawnId}`,
          ).toBe(true);
        }
      }
    }
  });

  it('does not embed spawns in solid tiles', async () => {
    const maps = await loadAreaMaps();
    for (const [areaId, map] of maps) {
      const grid = gridFor(map);
      for (const object of map.objects) {
        if (object.objectType !== 'spawn') continue;
        expect(
          footprintFree(grid, object.x, object.y),
          `${areaId} spawn ${String(object.properties.id)} at ${object.x},${object.y} is not inside a solid`,
        ).toBe(true);
      }
    }
  });

  it('reaches critical interactive objects: cave campfire, guild and dungeon chests, forest note, dungeon trigger', async () => {
    const maps = await loadAreaMaps();
    const expectations: Array<[string, string]> = [
      ['area_cave', 'campfire_spot'],
      ['area_cave', 'note'],
      ['area_cave', 'trigger'],
      ['area_guild', 'chest'],
      ['area_guild', 'trigger'],
      ['area_forest', 'trigger'],
      ['area_demon_1', 'note'],
      ['area_demon_1', 'trigger'],
      ['area_demon_2', 'chest'],
      ['area_demon_2', 'note'],
      ['area_demon_2', 'trigger'],
    ];
    for (const [areaId, objectType] of expectations) {
      const map = maps.get(areaId)!;
      const { visited } = explore(maps, areaId, 'start', false);
      const areaVisited = visited.get(areaId)!;
      for (const object of map.objects.filter((o) => o.objectType === objectType)) {
        expect(
          reachesObject(areaVisited, object),
          `${areaId} ${objectType} at ${object.x},${object.y} reachable from start`,
        ).toBe(true);
      }
    }
  });

  it('pairs every door with a door back into the origin area', async () => {
    const maps = await loadAreaMaps();
    for (const [areaId, map] of maps) {
      for (const door of map.objects.filter((o) => o.objectType === 'door')) {
        const toArea = String(door.properties.toArea);
        const back = maps
          .get(toArea)!
          .objects.some((o) => o.objectType === 'door' && String(o.properties.toArea) === areaId);
        expect(back, `${areaId} -> ${toArea} has a return door`).toBe(true);
      }
    }
  });
});
