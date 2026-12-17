// Tas Regara: 3 slot, satu jenis item ditumpuk hingga stackMax (12 untuk item biasa).
export const BAG_SLOTS = 3;
export const DEFAULT_STACK_MAX = 12;

export type BagSlot = { itemId: string; qty: number } | null;

export class Bag {
  readonly slots: [BagSlot, BagSlot, BagSlot] = [null, null, null];

  constructor(private stackMaxOf: (itemId: string) => number = () => DEFAULT_STACK_MAX) {}

  /** @returns jumlah yang berhasil disimpan (0 jika tas penuh). */
  add(itemId: string, qty: number): number {
    if (qty <= 0) return 0;
    const max = Math.max(1, Math.min(12, this.stackMaxOf(itemId)));
    let left = qty;
    for (const s of this.slots) {
      if (s && s.itemId === itemId && s.qty < max) {
        const put = Math.min(max - s.qty, left);
        s.qty += put;
        left -= put;
      }
    }
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      if (this.slots[i] === null) {
        const put = Math.min(max, left);
        this.slots[i] = { itemId, qty: put };
        left -= put;
      }
    }
    return qty - left;
  }

  /** @returns jumlah yang benar-benar dihapus. */
  remove(index: number, qty = 1): number {
    const s = this.slots[index];
    if (!s || qty <= 0) return 0;
    const removed = Math.min(s.qty, qty);
    s.qty -= removed;
    if (s.qty <= 0) this.slots[index] = null;
    return removed;
  }

  count(itemId: string): number {
    let n = 0;
    for (const s of this.slots) if (s && s.itemId === itemId) n += s.qty;
    return n;
  }

  has(itemId: string, qty = 1): boolean {
    return this.count(itemId) >= qty;
  }

  /** Hapus sejumlah item dari tumpukan mana pun. @returns jumlah terhapus. */
  removeItem(itemId: string, qty: number): number {
    let left = qty;
    let removed = 0;
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      const s = this.slots[i];
      if (!s || s.itemId !== itemId) continue;
      const take = Math.min(s.qty, left);
      s.qty -= take;
      left -= take;
      removed += take;
      if (s.qty <= 0) this.slots[i] = null;
    }
    return removed;
  }

  firstFreeIndex(): number {
    return this.slots.findIndex((s) => s === null);
  }

  /** Jumlah yang masih bisa ditampung untuk item tertentu. */
  spaceFor(itemId: string): number {
    const max = Math.max(1, Math.min(12, this.stackMaxOf(itemId)));
    let space = 0;
    for (const s of this.slots) {
      if (s === null) space += max;
      else if (s.itemId === itemId) space += Math.max(0, max - s.qty);
    }
    return space;
  }

  clear(): void {
    this.slots[0] = null;
    this.slots[1] = null;
    this.slots[2] = null;
  }

  load(slots: readonly ({ itemId: string; qty: number } | null)[]): void {
    for (let i = 0; i < BAG_SLOTS; i++) {
      const s = slots[i];
      this.slots[i] = s ? { itemId: s.itemId, qty: s.qty } : null;
    }
  }

  toJSON(): BagSlot[] {
    return this.slots.map((s) => (s ? { itemId: s.itemId, qty: s.qty } : null));
  }
}
