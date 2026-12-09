import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import { assetManifest, validateAssetManifest } from '../../src/assets/manifest';

describe('MVP starter content', () => {
  it('loads the documented areas, notes, creature examples, food, statuses, recipe, and combat config', () => {
    const content = loadContent();

    expect(content.areas()).toHaveLength(5);
    expect(content.notes()).toHaveLength(4);
    expect(content.item('item_strange_meat').type).toBe('ingredient');
    expect(content.item('item_cooked_meat').type).toBe('food');
    expect(content.enemy('enemy_slime').attacks).toContain('attack_slime_bump');
    expect(content.enemy('enemy_demon_grunt').drops[0]?.itemId).toBe('item_strange_meat');
    expect(content.status('poison').kind).toBe('dot');
    expect(content.status('slow').kind).toBe('modifier');
    expect(content.recipe('recipe_roast_meat').station).toBe('campfire');
    expect(content.combat.dash.distancePx).toBe(48);
    expect(() => validateAssetManifest(assetManifest, content.areas())).not.toThrow();
  });

  it('records that starter data and tuning values are provisional', () => {
    const content = loadContent();
    expect(content.provisional).toBe(true);
  });
});
