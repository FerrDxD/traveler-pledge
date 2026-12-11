import { describe, expect, it, vi } from 'vitest';
import type { AreaDef } from '../../src/content/schema';
import {
  AreaManager,
  findDoorAtPosition,
  findDoorOverlappingRect,
  findSpawn,
  type LoadedArea,
} from '../../src/world/AreaManager';
import type { WorldMapData } from '../../src/world/interpretWorldMap';

const AREAS: AreaDef[] = [
  { id: 'area_a', name: 'A', map: 'assets/maps/a.tmj', bundle: 'area:area_a', safe: true },
  { id: 'area_b', name: 'B', map: 'assets/maps/b.tmj', bundle: 'area:area_b', safe: false },
];

function makeMap(areaId: string, spawnIds: string[]): WorldMapData {
  const layer = {
    id: 1,
    name: 'ground',
    type: 'tilelayer' as const,
    width: 4,
    height: 4,
    data: Array<number>(16).fill(1),
  };
  return {
    width: 4,
    height: 4,
    tileWidth: 16,
    tileHeight: 16,
    tilesets: [{ firstGid: 1, source: 'placeholder.tsj' }],
    ground: layer,
    objects: [
      ...spawnIds.map((id, index) => ({
        id: index + 1,
        objectType: 'spawn' as const,
        x: 32 + index * 16,
        y: 48,
        width: 0,
        height: 0,
        properties: { id },
      })),
      {
        id: 99,
        name: `door-${areaId}`,
        objectType: 'door' as const,
        x: 48,
        y: 16,
        width: 16,
        height: 16,
        properties: { toArea: 'area_b', toSpawn: 'start' },
      },
    ],
  };
}

interface Harness {
  manager: AreaManager;
  events: string[];
  loadedByArea: Map<string, LoadedArea[]>;
  disposeByArea: Map<string, ReturnType<typeof vi.fn>[]>;
}

function makeHarness(options?: {
  failingAreas?: ReadonlySet<string>;
  spawns?: Readonly<Record<string, string[]>>;
  pendingArea?: string;
}): Harness {
  const events: string[] = [];
  const loadedByArea = new Map<string, LoadedArea[]>();
  const disposeByArea = new Map<string, ReturnType<typeof vi.fn>[]>();
  let releasePending: (() => void) | undefined;
  const pending = new Promise<void>((resolve) => {
    releasePending = resolve;
  });

  const manager = new AreaManager({
    areas: AREAS,
    transition: {
      fadeOut: async () => {
        events.push('fadeOut');
      },
      fadeIn: async () => {
        events.push('fadeIn');
      },
    },
    assets: {
      loadArea: async (areaId) => {
        events.push(`loadBundle:${areaId}`);
      },
      unloadArea: async (areaId) => {
        events.push(`unloadBundle:${areaId}`);
      },
    },
    loadArea: async (area) => {
      events.push(`load:${area.id}`);
      if (options?.pendingArea === area.id) await pending;
      if (options?.failingAreas?.has(area.id)) throw new Error(`cannot load ${area.id}`);
      const spawnIds = options?.spawns?.[area.id] ?? ['start'];
      const dispose = vi.fn(() => {
        events.push(`dispose:${area.id}`);
      });
      const loaded: LoadedArea = {
        areaId: area.id,
        map: makeMap(area.id, spawnIds),
        view: { areaId: area.id },
        dispose,
      };
      loadedByArea.set(area.id, [...(loadedByArea.get(area.id) ?? []), loaded]);
      disposeByArea.set(area.id, [...(disposeByArea.get(area.id) ?? []), dispose]);
      return loaded;
    },
    onAreaChanged: (loaded, spawn) => {
      events.push(`changed:${loaded.areaId}:${spawn.id}@${spawn.x},${spawn.y}`);
    },
  });

  return {
    manager,
    events,
    loadedByArea,
    disposeByArea,
    releasePending: () => releasePending?.(),
  } as Harness & { releasePending: () => void };
}

describe('AreaManager transitions', () => {
  it('runs fade-out, bundle load, map load, spawn swap, old cleanup, then fade-in', async () => {
    const harness = makeHarness();
    await harness.manager.enter('area_a', 'start');
    harness.events.length = 0;

    const result = await harness.manager.transitionTo('area_b', 'start');

    expect(result).toEqual({
      status: 'completed',
      areaId: 'area_b',
      spawnId: 'start',
      spawn: { id: 'start', x: 32, y: 48 },
    });
    expect(harness.manager.currentAreaId).toBe('area_b');
    expect(harness.events).toEqual([
      'fadeOut',
      'loadBundle:area_b',
      'load:area_b',
      'changed:area_b:start@32,48',
      'dispose:area_a',
      'unloadBundle:area_a',
      'fadeIn',
    ]);
  });

  it('rolls back without swapping when the destination spawn is missing', async () => {
    const harness = makeHarness({ spawns: { area_b: ['other'] } });
    await harness.manager.enter('area_a', 'start');
    harness.events.length = 0;

    const result = await harness.manager.transitionTo('area_b', 'start');

    expect(result.status).toBe('failed');
    if (result.status === 'failed') expect(result.reason).toContain('missing-spawn');
    expect(harness.manager.currentAreaId).toBe('area_a');
    expect(harness.disposeByArea.get('area_b')?.[0]).toHaveBeenCalledTimes(1);
    expect(harness.events).toEqual([
      'fadeOut',
      'loadBundle:area_b',
      'load:area_b',
      'dispose:area_b',
      'unloadBundle:area_b',
      'fadeIn',
    ]);
  });

  it('rolls back and unloads the new bundle when loading fails', async () => {
    const harness = makeHarness({ failingAreas: new Set(['area_b']) });
    await harness.manager.enter('area_a', 'start');
    harness.events.length = 0;

    const result = await harness.manager.transitionTo('area_b', 'start');

    expect(result.status).toBe('failed');
    expect(harness.manager.currentAreaId).toBe('area_a');
    expect(harness.events).toEqual([
      'fadeOut',
      'loadBundle:area_b',
      'load:area_b',
      'unloadBundle:area_b',
      'fadeIn',
    ]);
  });

  it('rejects an unknown destination area before fading or loading', async () => {
    const harness = makeHarness();
    await harness.manager.enter('area_a', 'start');
    harness.events.length = 0;

    const result = await harness.manager.transitionTo('area_missing', 'start');

    expect(result.status).toBe('failed');
    if (result.status === 'failed') expect(result.reason).toContain('unknown-area');
    expect(harness.events).toEqual([]);
    expect(harness.manager.currentAreaId).toBe('area_a');
  });

  it('serializes transitions and fails the concurrent call without a second load', async () => {
    const harness = makeHarness({ pendingArea: 'area_b' });
    await harness.manager.enter('area_a', 'start');
    harness.events.length = 0;

    const first = harness.manager.transitionTo('area_b', 'start');
    const second = await harness.manager.transitionTo('area_b', 'start');

    expect(second.status).toBe('failed');
    if (second.status === 'failed') expect(second.reason).toContain('transition-in-progress');
    await vi.waitFor(() => {
      expect(harness.events).toContain('load:area_b');
    });
    expect(harness.events.filter((event) => event === 'load:area_b')).toHaveLength(1);

    (harness as Harness & { releasePending: () => void }).releasePending();
    await expect(first).resolves.toMatchObject({ status: 'completed', areaId: 'area_b' });
    expect(harness.manager.currentAreaId).toBe('area_b');
    expect(harness.manager.isTransitioning).toBe(false);
  });

  it('disposes each previous view and bundle on repeated transitions', async () => {
    const harness = makeHarness();
    await harness.manager.enter('area_a', 'start');

    await harness.manager.transitionTo('area_b', 'start');
    await harness.manager.transitionTo('area_a', 'start');

    expect(harness.manager.currentAreaId).toBe('area_a');
    expect(harness.disposeByArea.get('area_a')?.[0]).toHaveBeenCalledTimes(1);
    expect(harness.disposeByArea.get('area_b')?.[0]).toHaveBeenCalledTimes(1);
    expect(harness.disposeByArea.get('area_a')?.[1]).not.toHaveBeenCalled();
    expect(harness.events.filter((event) => event === 'unloadBundle:area_a')).toHaveLength(1);
    expect(harness.events.filter((event) => event === 'unloadBundle:area_b')).toHaveLength(1);
  });

  it('adopts a synchronously built current area and disposes it on transition', async () => {
    const harness = makeHarness();
    const dispose = vi.fn();
    harness.manager.adopt(
      { areaId: 'area_a', map: makeMap('area_a', ['start']), dispose },
      'start',
    );
    harness.events.length = 0;

    await harness.manager.transitionTo('area_b', 'start');

    expect(dispose).toHaveBeenCalledTimes(1);
    expect(harness.manager.currentAreaId).toBe('area_b');
  });
});

describe('area map helpers', () => {
  it('finds spawns by id and ignores other object types', () => {
    const map = makeMap('area_a', ['start', 'from_b']);

    expect(findSpawn(map, 'from_b')).toEqual({ id: 'from_b', x: 48, y: 48 });
    expect(findSpawn(map, 'door-area_a')).toBeUndefined();
    expect(findSpawn(map, 'missing')).toBeUndefined();
  });

  it('finds a door overlapping a collider-sized rect, including partial overlap at the door edge', () => {
    const map = makeMap('area_a', ['start']);
    // Door rect is (48, 16, 16, 16). A 10x8 rect just overlapping its bottom
    // edge still counts; a rect merely touching the edge or fully clear of it does not.
    expect(
      findDoorOverlappingRect(map, { x: 52, y: 28, width: 10, height: 8 })?.properties.toArea,
    ).toBe('area_b');
    expect(findDoorOverlappingRect(map, { x: 52, y: 32, width: 10, height: 8 })).toBeUndefined();
    expect(findDoorOverlappingRect(map, { x: 0, y: 48, width: 10, height: 8 })).toBeUndefined();
    expect(findDoorOverlappingRect(map, { x: 52, y: 20, width: 0, height: 8 })).toBeUndefined();
  });

  it('finds a door containing a world position', () => {
    const map = makeMap('area_a', ['start']);

    expect(findDoorAtPosition(map, 56, 24)?.properties.toArea).toBe('area_b');
    expect(findDoorAtPosition(map, 47, 24)).toBeUndefined();
    expect(findDoorAtPosition(map, 32, 48)).toBeUndefined();
  });
});
