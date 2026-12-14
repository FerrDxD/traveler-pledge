export type BagSlot = { itemId: string; qty: number } | null;

/**
 * Three-slot bag (ARCHITECT §12.1). Stack limits come from item data via the
 * injected lookup; `add` fills existing stacks first, then empty slots, and
 * returns how much actually fit — a full bag stores nothing extra.
 */
export class Bag {
  readonly slots: [BagSlot, BagSlot, BagSlot] = [null, null, null];

  /**
   * Replaces every slot from a save, preserving the exact layout the player
   * had (stacks are not re-merged). Stacks above the item's maximum are
   * clamped; unknown or invalid entries become empty slots.
   */
  replaceSlots(slots: readonly (BagSlot | null)[]): void {
    for (let index = 0; index < this.slots.length; index += 1) {
      this.slots[index] = this.normalizeSlot(slots[index] ?? null);
    }
  }

  private normalizeSlot(slot: BagSlot | null): BagSlot {
    if (!slot || !slot.itemId) return null;
    const qty = Math.floor(slot.qty);
    if (!Number.isFinite(qty) || qty <= 0) return null;
    let max: number;
    try {
      max = this.stackMaxOf(slot.itemId);
    } catch {
      return null;
    }
    if (!Number.isInteger(max) || max <= 0) return null;
    return { itemId: slot.itemId, qty: Math.min(max, qty) };
  }

  constructor(private readonly stackMaxOf: (itemId: string) => number) {
    if (typeof stackMaxOf !== 'function') {
      throw new Error('Bag requires a stackMaxOf lookup function.');
    }
  }

  add(itemId: string, qty: number): number {
    if (!itemId) throw new Error('Bag itemId must be non-empty.');
    validateQty(qty);
    const max = this.stackMaxOf(itemId);
    if (!Number.isInteger(max) || max <= 0) {
      throw new Error(`Stack max for "${itemId}" must be a positive integer.`);
    }
    let left = qty;
    for (const slot of this.slots) {
      if (left === 0) break;
      if (slot && slot.itemId === itemId && slot.qty < max) {
        const put = Math.min(max - slot.qty, left);
        slot.qty += put;
        left -= put;
      }
    }
    for (let i = 0; i < this.slots.length && left > 0; i += 1) {
      if (this.slots[i] === null) {
        const put = Math.min(max, left);
        this.slots[i] = { itemId, qty: put };
        left -= put;
      }
    }
    return qty - left;
  }

  remove(index: number, qty = 1): number {
    if (!Number.isInteger(index) || index < 0 || index >= this.slots.length) {
      throw new RangeError(`Bag slot index ${index} is out of range.`);
    }
    validateQty(qty);
    const slot = this.slots[index];
    if (!slot) return 0;
    const removed = Math.min(slot.qty, qty);
    slot.qty -= removed;
    if (slot.qty <= 0) this.slots[index] = null;
    return removed;
  }

  removeByItemId(itemId: string, qty: number): number {
    validateQty(qty);
    let left = qty;
    let removed = 0;
    for (let i = 0; i < this.slots.length && left > 0; i += 1) {
      const slot = this.slots[i];
      if (!slot || slot.itemId !== itemId) continue;
      const take = Math.min(slot.qty, left);
      slot.qty -= take;
      if (slot.qty <= 0) this.slots[i] = null;
      removed += take;
      left -= take;
    }
    return removed;
  }

  countOf(itemId: string): number {
    let total = 0;
    for (const slot of this.slots) {
      if (slot && slot.itemId === itemId) total += slot.qty;
    }
    return total;
  }

  has(itemId: string): boolean {
    return this.countOf(itemId) > 0;
  }
}

function validateQty(qty: number): void {
  if (!Number.isInteger(qty) || qty <= 0) {
    throw new RangeError('Bag quantity must be a positive integer.');
  }
}
