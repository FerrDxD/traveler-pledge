import type { AreaDef } from '../content/schema';
import type { WorldMapData, WorldObject } from './interpretWorldMap';

export interface AreaSpawn {
  id: string;
  x: number;
  y: number;
}

/** A loaded area prepared by the presentation layer; the manager only owns its lifecycle. */
export interface LoadedArea {
  areaId: string;
  map: WorldMapData;
  view?: unknown;
  dispose?: () => void;
}

export interface AreaTransitionAdapter {
  fadeOut(): Promise<void>;
  fadeIn(): Promise<void>;
}

export interface AreaAssetService {
  loadArea(areaId: string): Promise<void>;
  unloadArea(areaId: string): Promise<void>;
}

export type AreaLoader = (area: AreaDef) => Promise<LoadedArea>;

export interface AreaManagerDeps {
  areas: readonly AreaDef[];
  loadArea: AreaLoader;
  assets?: AreaAssetService;
  transition?: AreaTransitionAdapter;
  onAreaChanged?: (loaded: LoadedArea, spawn: AreaSpawn) => void;
}

export type AreaTransitionResult =
  | { status: 'completed'; areaId: string; spawnId: string; spawn: AreaSpawn }
  | { status: 'failed'; areaId: string; spawnId: string; reason: string };

export function findSpawn(map: WorldMapData, spawnId: string): AreaSpawn | undefined {
  const object = map.objects.find(
    (candidate) => candidate.objectType === 'spawn' && candidate.properties.id === spawnId,
  );
  return object ? { id: spawnId, x: object.x, y: object.y } : undefined;
}

export interface WorldRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Door whose rectangle overlaps the given rect (typically the player collider), edges touching excluded. */
export function findDoorOverlappingRect(
  map: WorldMapData,
  rect: WorldRect,
): WorldObject | undefined {
  if (
    !Number.isFinite(rect.x) ||
    !Number.isFinite(rect.y) ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height) ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    return undefined;
  }
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  return map.objects.find(
    (object) =>
      object.objectType === 'door' &&
      object.visible !== false &&
      right > object.x &&
      rect.x < object.x + object.width &&
      bottom > object.y &&
      rect.y < object.y + object.height,
  );
}

export function findDoorAtPosition(
  map: WorldMapData,
  x: number,
  y: number,
): WorldObject | undefined {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  return map.objects.find(
    (object) =>
      object.objectType === 'door' &&
      object.visible !== false &&
      x >= object.x &&
      x < object.x + object.width &&
      y >= object.y &&
      y < object.y + object.height,
  );
}

function errorReason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Serialized area transitions. A transition only swaps the current area after
 * the destination bundle, map, and spawn have validated; failures dispose the
 * incoming area, unload its bundle, fade back in, and keep the old area.
 */
export class AreaManager {
  private readonly areasById: ReadonlyMap<string, AreaDef>;
  private currentLoaded?: LoadedArea;
  private activeSpawnId?: string;
  private transitioning = false;

  constructor(private readonly deps: AreaManagerDeps) {
    this.areasById = new Map(deps.areas.map((area) => [area.id, area]));
  }

  get currentAreaId(): string | undefined {
    return this.currentLoaded?.areaId;
  }

  get currentMap(): WorldMapData | undefined {
    return this.currentLoaded?.map;
  }

  get currentSpawnId(): string | undefined {
    return this.activeSpawnId;
  }

  get isTransitioning(): boolean {
    return this.transitioning;
  }

  /** Register a synchronously built area as current, for example the first placeholder map. */
  adopt(loaded: LoadedArea, spawnId: string): void {
    if (!findSpawn(loaded.map, spawnId)) {
      throw new Error(`Cannot adopt area "${loaded.areaId}": missing spawn "${spawnId}"`);
    }
    this.currentLoaded = loaded;
    this.activeSpawnId = spawnId;
  }

  enter(areaId: string, spawnId: string): Promise<AreaTransitionResult> {
    return this.switchTo(areaId, spawnId, false);
  }

  transitionTo(areaId: string, spawnId: string): Promise<AreaTransitionResult> {
    return this.switchTo(areaId, spawnId, true);
  }

  private async switchTo(
    areaId: string,
    spawnId: string,
    useFade: boolean,
  ): Promise<AreaTransitionResult> {
    if (this.transitioning) {
      return {
        status: 'failed',
        areaId,
        spawnId,
        reason: `transition-in-progress: cannot switch to "${areaId}"`,
      };
    }
    const area = this.areasById.get(areaId);
    if (!area) {
      return {
        status: 'failed',
        areaId,
        spawnId,
        reason: `unknown-area: "${areaId}" is not defined`,
      };
    }

    this.transitioning = true;
    try {
      if (useFade) {
        try {
          await this.deps.transition?.fadeOut();
        } catch (error) {
          return {
            status: 'failed',
            areaId,
            spawnId,
            reason: `fade-out-failed: ${errorReason(error)}`,
          };
        }
      }

      const previous = this.currentLoaded;
      const previousSpawnId = this.activeSpawnId;
      let loaded: LoadedArea | undefined;
      let bundleLoaded = false;
      let spawn: AreaSpawn | undefined;
      try {
        await this.deps.assets?.loadArea(area.id);
        bundleLoaded = true;
        loaded = await this.deps.loadArea(area);
        if (loaded.areaId !== area.id) {
          throw new Error(`loaded area "${loaded.areaId}" does not match requested "${area.id}"`);
        }
        spawn = findSpawn(loaded.map, spawnId);
        if (!spawn) {
          throw new Error(`missing-spawn: "${spawnId}" not found in area "${area.id}"`);
        }
      } catch (error) {
        this.disposeLoaded(loaded);
        if (bundleLoaded && previous?.areaId !== area.id) {
          await this.unloadQuietly(area.id);
        }
        if (useFade) await this.fadeInQuietly();
        const reason = errorReason(error);
        return {
          status: 'failed',
          areaId,
          spawnId,
          reason: reason.startsWith('missing-spawn') ? reason : `load-failed: ${reason}`,
        };
      }

      const incoming = loaded!;
      const incomingSpawn = spawn!;
      this.currentLoaded = incoming;
      this.activeSpawnId = spawnId;
      try {
        this.deps.onAreaChanged?.(incoming, incomingSpawn);
      } catch (error) {
        this.currentLoaded = previous;
        this.activeSpawnId = previousSpawnId;
        this.disposeLoaded(incoming);
        if (previous?.areaId !== area.id) await this.unloadQuietly(area.id);
        if (useFade) await this.fadeInQuietly();
        return {
          status: 'failed',
          areaId,
          spawnId,
          reason: `apply-failed: ${errorReason(error)}`,
        };
      }

      if (previous && previous !== incoming) {
        this.disposeLoaded(previous);
        if (previous.areaId !== area.id) await this.unloadQuietly(previous.areaId);
      }
      if (useFade) await this.fadeInQuietly();
      return { status: 'completed', areaId, spawnId, spawn: incomingSpawn };
    } finally {
      this.transitioning = false;
    }
  }

  private disposeLoaded(loaded: LoadedArea | undefined): void {
    try {
      loaded?.dispose?.();
    } catch {
      // Cleanup is best-effort: a dispose failure must not strand the player.
    }
  }

  private async unloadQuietly(areaId: string): Promise<void> {
    try {
      await this.deps.assets?.unloadArea(areaId);
    } catch {
      // The destination area is already settled; unload failures are not fatal.
    }
  }

  private async fadeInQuietly(): Promise<void> {
    try {
      await this.deps.transition?.fadeIn();
    } catch {
      // Keep the settled current area even if fading back in fails.
    }
  }
}
