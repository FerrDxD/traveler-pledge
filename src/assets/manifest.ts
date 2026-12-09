import type { AreaDef } from '../content/schema';

export interface AssetEntry {
  alias: string;
  src: string;
}

export interface AssetBundle {
  name: string;
  assets: AssetEntry[];
}

export interface AssetManifest {
  bundles: AssetBundle[];
}

export const assetManifest: AssetManifest = {
  bundles: [
    { name: 'boot', assets: [] },
    { name: 'core', assets: [] },
    { name: 'area:area_guild', assets: [] },
    { name: 'area:area_forest', assets: [] },
    { name: 'area:area_demon_1', assets: [] },
    { name: 'area:area_demon_2', assets: [] },
    { name: 'area:area_cave', assets: [] },
  ],
};

export class AssetManifestError extends Error {
  constructor(message: string) {
    super(`Asset manifest: ${message}`);
    this.name = 'AssetManifestError';
  }
}

export function validateAssetManifest(
  manifest: AssetManifest,
  areas: readonly Pick<AreaDef, 'id' | 'bundle'>[],
): void {
  const bundles = new Map<string, AssetBundle>();
  const aliases = new Set<string>();
  for (const bundle of manifest.bundles) {
    if (bundles.has(bundle.name))
      throw new AssetManifestError(`duplicate bundle name "${bundle.name}".`);
    bundles.set(bundle.name, bundle);
    for (const asset of bundle.assets) {
      if (aliases.has(asset.alias))
        throw new AssetManifestError(`duplicate asset alias "${asset.alias}".`);
      aliases.add(asset.alias);
      if (!asset.alias || !asset.src)
        throw new AssetManifestError(`asset in "${bundle.name}" requires alias and src.`);
    }
  }
  for (const required of ['boot', 'core']) {
    if (!bundles.has(required))
      throw new AssetManifestError(`required bundle "${required}" is missing.`);
  }
  const expectedAreas = new Set(areas.map((area) => `area:${area.id}`));
  for (const area of areas) {
    const expected = `area:${area.id}`;
    if (area.bundle !== expected)
      throw new AssetManifestError(`area "${area.id}" must reference bundle "${expected}".`);
    if (!bundles.has(area.bundle))
      throw new AssetManifestError(`area "${area.id}" references missing bundle "${area.bundle}".`);
  }
  for (const name of bundles.keys()) {
    if (name.startsWith('area:') && !expectedAreas.has(name))
      throw new AssetManifestError(`orphan area bundle "${name}".`);
  }
}
