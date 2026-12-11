import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import { interpretWorldMap, type WorldMapData } from '../../src/world/interpretWorldMap';
import { parseTiledMap } from '../../src/world/parseTiledMap';

const EXPECTED_AREA_IDS = [
  'area_guild',
  'area_forest',
  'area_demon_1',
  'area_demon_2',
  'area_cave',
];

async function loadAreaMaps(): Promise<Map<string, WorldMapData>> {
  const content = loadContent();
  const maps = new Map<string, WorldMapData>();
  for (const area of content.areas()) {
    const raw = JSON.parse(
      await readFile(join(process.cwd(), 'public', area.map), 'utf8'),
    ) as unknown;
    maps.set(area.id, interpretWorldMap(parseTiledMap(raw)));
  }
  return maps;
}

describe('five MVP placeholder area maps', () => {
  it('matches the documented area metadata and every map file parses through the Tiled pipeline', async () => {
    const content = loadContent();
    expect(
      content
        .areas()
        .map((area) => area.id)
        .sort(),
    ).toEqual([...EXPECTED_AREA_IDS].sort());

    const maps = await loadAreaMaps();
    expect([...maps.keys()].sort()).toEqual([...EXPECTED_AREA_IDS].sort());
    for (const map of maps.values()) {
      expect(map.tileWidth).toBe(16);
      expect(map.tileHeight).toBe(16);
      expect(map.ground).toBeDefined();
      expect(map.objects.length).toBeGreaterThan(0);
    }
  });

  it('includes every required layer convention on each map', async () => {
    const maps = await loadAreaMaps();
    for (const map of maps.values()) {
      expect(map.decor).toBeDefined();
      expect(map.collision).toBeDefined();
      expect(map.above).toBeDefined();
      expect(map.decor?.data).toHaveLength(map.width * map.height);
      expect(map.collision?.data).toHaveLength(map.width * map.height);
    }
  });

  it('gives every area a start spawn', async () => {
    const maps = await loadAreaMaps();
    for (const map of maps.values()) {
      expect(map.objects.some((o) => o.objectType === 'spawn' && o.properties.id === 'start')).toBe(
        true,
      );
    }
  });

  it('points every door at a known area and an existing destination spawn', async () => {
    const maps = await loadAreaMaps();
    for (const [areaId, map] of maps) {
      const doors = map.objects.filter((o) => o.objectType === 'door');
      expect(doors.length, `${areaId} should have at least one door`).toBeGreaterThan(0);
      for (const door of doors) {
        const toArea = String(door.properties.toArea);
        const toSpawn = String(door.properties.toSpawn);
        const destination = maps.get(toArea);
        expect(destination, `${areaId} door -> ${toArea}`).toBeDefined();
        expect(
          destination?.objects.some((o) => o.objectType === 'spawn' && o.properties.id === toSpawn),
          `${areaId} door -> ${toArea}:${toSpawn} spawn exists`,
        ).toBe(true);
      }
    }
  });

  it('connects guild to forest, forest to demon_1 and cave, and demon_1 to demon_2', async () => {
    const maps = await loadAreaMaps();
    const doorTargets = (areaId: string): string[] =>
      (maps.get(areaId)?.objects ?? [])
        .filter((o) => o.objectType === 'door')
        .map((o) => String(o.properties.toArea));

    expect(doorTargets('area_guild')).toContain('area_forest');
    expect(doorTargets('area_forest')).toEqual(
      expect.arrayContaining(['area_guild', 'area_demon_1', 'area_cave']),
    );
    expect(doorTargets('area_demon_1')).toEqual(
      expect.arrayContaining(['area_forest', 'area_demon_2']),
    );
    expect(doorTargets('area_demon_2')).toContain('area_demon_1');
    expect(doorTargets('area_cave')).toContain('area_forest');
  });

  it('places a campfire spot in the safe cave and a dungeon interior in demon_2', async () => {
    const maps = await loadAreaMaps();
    const cave = maps.get('area_cave')!;
    expect(cave.objects.some((o) => o.objectType === 'campfire_spot')).toBe(true);

    const demon2 = maps.get('area_demon_2')!;
    const dungeonTrigger = demon2.objects.find(
      (o) => o.objectType === 'trigger' && o.name === 'dungeon_enter',
    );
    expect(dungeonTrigger).toBeDefined();
    // The dungeon subsection sits in the eastern part of demon_2, past the partition gap.
    expect(dungeonTrigger!.x).toBeGreaterThanOrEqual(20 * 16);
    expect(demon2.objects.some((o) => o.objectType === 'enemy_spawn' && o.x >= 20 * 16)).toBe(true);
  });

  it('keeps layouts distinct instead of duplicating one template', async () => {
    const maps = await loadAreaMaps();
    const signatures = [...maps.values()].map(
      (map) =>
        `${map.width}x${map.height}:${map.collision?.data.join(',').length}:${map.ground.data[0]}`,
    );
    expect(new Set(signatures).size).toBe(maps.size);
    const collisionSets = [...maps.values()].map((map) => map.collision?.data.join(','));
    expect(new Set(collisionSets).size).toBe(maps.size);
  });
});
