import { Assets } from 'pixi.js';
import type { AssetManifest } from './manifest';

export interface AssetBackend {
  init(manifest: AssetManifest): Promise<void>;
  loadBundle(name: string): Promise<unknown>;
  unloadBundle(name: string): Promise<void>;
}

export const pixiAssetBackend: AssetBackend = {
  async init(manifest) {
    await Assets.init({ manifest });
  },
  async loadBundle(name) {
    return Assets.loadBundle(name);
  },
  async unloadBundle(name) {
    await Assets.unloadBundle(name);
  },
};

export class AssetLoadError extends Error {
  constructor(
    readonly bundle: string,
    cause: unknown,
  ) {
    super(
      `Failed to load asset bundle "${bundle}": ${cause instanceof Error ? cause.message : String(cause)}`,
      { cause },
    );
    this.name = 'AssetLoadError';
  }
}

export class AssetLoader {
  private initialization?: Promise<void>;
  private readonly loaded = new Set<string>();
  private readonly inFlight = new Map<string, Promise<void>>();
  private readonly operations = new Map<string, Promise<void>>();
  private readonly areaBundles = new Map<string, string>();

  constructor(
    private readonly backend: AssetBackend,
    private readonly manifest: AssetManifest,
    areaIds: readonly string[],
  ) {
    for (const areaId of areaIds) this.areaBundles.set(areaId, `area:${areaId}`);
  }

  initialize(): Promise<void> {
    if (!this.initialization) {
      this.initialization = (async () => {
        await this.backend.init(this.manifest);
        await this.load('boot');
        await this.load('core');
      })().catch((error: unknown) => {
        this.initialization = undefined;
        throw error;
      });
    }
    return this.initialization;
  }

  async loadArea(areaId: string): Promise<void> {
    const bundle = this.areaBundles.get(areaId);
    if (!bundle) throw new Error(`Unknown area "${areaId}" has no asset bundle.`);
    await this.load(bundle);
  }

  async unloadArea(areaId: string): Promise<void> {
    const bundle = this.areaBundles.get(areaId);
    if (!bundle) throw new Error(`Unknown area "${areaId}" has no asset bundle.`);
    await this.serialize(bundle, async () => {
      if (!this.loaded.has(bundle)) return;
      try {
        await this.backend.unloadBundle(bundle);
        this.loaded.delete(bundle);
      } catch (error) {
        throw new AssetLoadError(bundle, error);
      }
    });
  }

  private async load(bundle: string): Promise<void> {
    await this.serialize(bundle, async () => {
      if (this.loaded.has(bundle)) return;
      const pending = this.inFlight.get(bundle);
      if (pending) return pending;
      const request = this.backend
        .loadBundle(bundle)
        .then(() => {
          this.loaded.add(bundle);
        })
        .catch((error: unknown) => {
          throw new AssetLoadError(bundle, error);
        })
        .finally(() => {
          this.inFlight.delete(bundle);
        });
      this.inFlight.set(bundle, request);
      return request;
    });
  }

  private serialize(bundle: string, operation: () => Promise<void>): Promise<void> {
    const previous = this.operations.get(bundle) ?? Promise.resolve();
    const current = previous.catch(() => {}).then(operation);
    this.operations.set(bundle, current);
    return current.finally(() => {
      if (this.operations.get(bundle) === current) this.operations.delete(bundle);
    });
  }
}
