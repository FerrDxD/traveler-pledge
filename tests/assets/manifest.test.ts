import { describe, expect, it } from 'vitest';
import { validateAssetManifest } from '../../src/assets/manifest';

const areas = [{ id: 'area_a', name: 'A', map: 'a.tmj', bundle: 'area:area_a', safe: true }];
const validManifest = {
  bundles: [
    { name: 'boot', assets: [] },
    { name: 'core', assets: [] },
    { name: 'area:area_a', assets: [] },
  ],
};

describe('asset manifest validation', () => {
  it('accepts required bundles for each area, including empty bundles pending asset exports', () => {
    expect(() => validateAssetManifest(validManifest, areas)).not.toThrow();
  });

  it.each([
    ['missing boot', { bundles: validManifest.bundles.slice(1) }],
    ['missing core', { bundles: [validManifest.bundles[0]!, validManifest.bundles[2]!] }],
    ['missing area', { bundles: validManifest.bundles.slice(0, 2) }],
    ['orphan area', { bundles: [...validManifest.bundles, { name: 'area:other', assets: [] }] }],
    ['duplicate name', { bundles: [...validManifest.bundles, { name: 'core', assets: [] }] }],
    [
      'duplicate alias',
      {
        bundles: [
          { name: 'boot', assets: [{ alias: 'same', src: 'a.png' }] },
          { name: 'core', assets: [{ alias: 'same', src: 'b.png' }] },
          validManifest.bundles[2]!,
        ],
      },
    ],
  ])('rejects %s', (_label, manifest) => {
    expect(() => validateAssetManifest(manifest, areas)).toThrow();
  });
});
