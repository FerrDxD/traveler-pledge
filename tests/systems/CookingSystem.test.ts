import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import { Bag } from '../../src/game/Bag';
import { CookingSystem } from '../../src/systems/CookingSystem';

function setup() {
  const content = loadContent();
  const bag = new Bag((itemId) => content.item(itemId).stackMax);
  const cooking = new CookingSystem();
  return { content, bag, cooking, recipe: content.recipe('recipe_roast_meat') };
}

describe('CookingSystem', () => {
  it('consumes the input at start and delivers the output when the timer finishes', () => {
    const { bag, cooking, recipe } = setup();
    bag.add('item_strange_meat', 2);

    expect(cooking.start(recipe, bag, 1000)).toBe(true);
    expect(bag.countOf('item_strange_meat')).toBe(1);
    expect(cooking.isCooking).toBe(true);
    expect(cooking.remainingMs(2000)).toBe(2000); // recipe timeMs = 3000

    expect(cooking.update(bag, 3999)).toEqual({ completed: false });
    expect(bag.countOf('item_cooked_meat')).toBe(0);

    expect(cooking.update(bag, 4000)).toEqual({
      completed: true,
      outputItemId: 'item_cooked_meat',
      addedQty: 1,
      leftoverQty: 0,
    });
    expect(bag.countOf('item_cooked_meat')).toBe(1);
    expect(cooking.isCooking).toBe(false);
  });

  it('cannot start without the input item or while already cooking', () => {
    const { bag, cooking, recipe } = setup();
    expect(cooking.start(recipe, bag, 0)).toBe(false);

    bag.add('item_strange_meat', 2);
    expect(cooking.start(recipe, bag, 0)).toBe(true);
    expect(cooking.start(recipe, bag, 100)).toBe(false);
    expect(bag.countOf('item_strange_meat')).toBe(1);
  });

  it('reports leftover output when the bag has filled up by completion time', () => {
    const { bag, cooking, recipe } = setup();
    bag.add('item_strange_meat', 1);
    expect(cooking.start(recipe, bag, 0)).toBe(true);
    bag.add('item_cooked_meat', 36); // fills the bag before the timer finishes
    expect(cooking.update(bag, 3000)).toEqual({
      completed: true,
      outputItemId: 'item_cooked_meat',
      addedQty: 0,
      leftoverQty: 1,
    });
  });

  it('update without an active cook is a no-op', () => {
    const { bag, cooking } = setup();
    expect(cooking.update(bag, 9999)).toEqual({ completed: false });
  });
});
