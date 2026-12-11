import { describe, expect, it } from 'vitest';
import { Bag } from '../../src/game/Bag';

const STACK_MAX: Record<string, number> = {
  item_strange_meat: 12,
  item_guild_letter: 1,
};

function makeBag(): Bag {
  return new Bag((itemId) => {
    const max = STACK_MAX[itemId];
    if (max === undefined) throw new Error(`unknown item ${itemId}`);
    return max;
  });
}

describe('Bag.add', () => {
  it('fills existing stacks before empty slots and returns the stored amount', () => {
    const bag = makeBag();
    expect(bag.add('item_strange_meat', 5)).toBe(5);
    expect(bag.add('item_strange_meat', 10)).toBe(10);
    expect(bag.slots[0]).toEqual({ itemId: 'item_strange_meat', qty: 12 });
    expect(bag.slots[1]).toEqual({ itemId: 'item_strange_meat', qty: 3 });
    expect(bag.slots[2]).toBeNull();
  });

  it('returns a partial amount when the bag fills up and 0 when full', () => {
    const bag = makeBag();
    expect(bag.add('item_strange_meat', 36)).toBe(36);
    expect(bag.add('item_strange_meat', 1)).toBe(0);
    expect(bag.add('item_guild_letter', 1)).toBe(0);
    expect(bag.countOf('item_strange_meat')).toBe(36);
  });

  it('stores quest items one per slot (stackMax from data)', () => {
    const bag = makeBag();
    expect(bag.add('item_guild_letter', 2)).toBe(2);
    expect(bag.slots[0]).toEqual({ itemId: 'item_guild_letter', qty: 1 });
    expect(bag.slots[1]).toEqual({ itemId: 'item_guild_letter', qty: 1 });
  });

  it('rejects invalid quantities and unknown items', () => {
    const bag = makeBag();
    expect(() => bag.add('item_strange_meat', 0)).toThrow();
    expect(() => bag.add('item_strange_meat', -2)).toThrow();
    expect(() => bag.add('item_strange_meat', 1.5)).toThrow();
    expect(() => bag.add('item_strange_meat', Number.NaN)).toThrow();
    expect(() => bag.add('unknown_item', 1)).toThrow();
  });
});

describe('Bag.remove', () => {
  it('removes from a slot and clears it at zero', () => {
    const bag = makeBag();
    bag.add('item_strange_meat', 5);
    expect(bag.remove(0, 2)).toBe(2);
    expect(bag.slots[0]).toEqual({ itemId: 'item_strange_meat', qty: 3 });
    expect(bag.remove(0)).toBe(1); // default qty 1
    expect(bag.remove(0, 99)).toBe(2); // clamped to what is there
    expect(bag.slots[0]).toBeNull();
    expect(bag.remove(0, 1)).toBe(0);
  });

  it('rejects invalid slot indices and quantities', () => {
    const bag = makeBag();
    bag.add('item_strange_meat', 1);
    expect(() => bag.remove(3, 1)).toThrow();
    expect(() => bag.remove(-1, 1)).toThrow();
    expect(() => bag.remove(0, 0)).toThrow();
    expect(() => bag.remove(0, 1.5)).toThrow();
  });

  it('removeByItemId removes across stacks and reports the amount removed', () => {
    const bag = makeBag();
    bag.add('item_strange_meat', 20); // 12 + 8
    expect(bag.removeByItemId('item_strange_meat', 15)).toBe(15);
    expect(bag.countOf('item_strange_meat')).toBe(5);
    expect(bag.removeByItemId('item_guild_letter', 1)).toBe(0);
    expect(bag.has('item_strange_meat')).toBe(true);
    expect(bag.has('item_guild_letter')).toBe(false);
  });
});
