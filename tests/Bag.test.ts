import { describe, it, expect } from 'vitest';
import { Bag } from '@/game/Bag';

const maxOf = (id: string) => (id === 'item_dungeon_key' ? 1 : 12);

describe('Bag', () => {
  it('3 slot dan tumpukan maksimal 12', () => {
    const bag = new Bag(maxOf);
    expect(bag.add('item_strange_meat', 5)).toBe(5);
    expect(bag.add('item_strange_meat', 10)).toBe(10);
    expect(bag.count('item_strange_meat')).toBe(15);
    expect(bag.slots[0]).toEqual({ itemId: 'item_strange_meat', qty: 12 });
    expect(bag.slots[1]).toEqual({ itemId: 'item_strange_meat', qty: 3 });
  });

  it('tas penuh mengembalikan 0 dan item tidak tersimpan', () => {
    const bag = new Bag(maxOf);
    expect(bag.add('a', 12)).toBe(12);
    expect(bag.add('b', 12)).toBe(12);
    expect(bag.add('c', 12)).toBe(12);
    expect(bag.add('d', 5)).toBe(0);
    expect(bag.add('item_strange_meat', 1)).toBe(0);
    expect(bag.slots[2]).toEqual({ itemId: 'c', qty: 12 });
  });

  it('sisa pickup benar saat ruang tidak cukup', () => {
    const bag = new Bag(maxOf);
    bag.add('a', 12);
    bag.add('b', 12);
    bag.add('c', 8);
    expect(bag.add('c', 8)).toBe(4);
    expect(bag.count('c')).toBe(12);
    // tidak ada slot kosong lagi: item baru tidak bisa disimpan
    expect(bag.add('d', 3)).toBe(0);
    expect(bag.count('d')).toBe(0);
    expect(bag.spaceFor('e')).toBe(0);
    bag.removeItem('c', 5);
    expect(bag.spaceFor('c')).toBe(5);
    expect(bag.spaceFor('e')).toBe(0);
  });

  it('item quest stackMax 1 memakai slot terpisah', () => {
    const bag = new Bag(maxOf);
    expect(bag.add('item_dungeon_key', 2)).toBe(2);
    expect(bag.slots[0]).toEqual({ itemId: 'item_dungeon_key', qty: 1 });
    expect(bag.slots[1]).toEqual({ itemId: 'item_dungeon_key', qty: 1 });
    expect(bag.add('item_dungeon_key', 2)).toBe(1);
  });

  it('remove mengosongkan slot saat habis', () => {
    const bag = new Bag(maxOf);
    bag.add('item_strange_meat', 3);
    expect(bag.remove(0, 2)).toBe(2);
    expect(bag.slots[0]).toEqual({ itemId: 'item_strange_meat', qty: 1 });
    expect(bag.remove(0, 5)).toBe(1);
    expect(bag.slots[0]).toBeNull();
  });

  it('removeItem menghapus lintas tumpukan', () => {
    const bag = new Bag(maxOf);
    bag.add('item_strange_meat', 15);
    expect(bag.removeItem('item_strange_meat', 14)).toBe(14);
    expect(bag.count('item_strange_meat')).toBe(1);
    expect(bag.slots[0]).toBeNull();
  });
});
