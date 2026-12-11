import { describe, expect, it, vi } from 'vitest';
import { ObjectPool } from '../../src/utils/ObjectPool';

describe('ObjectPool', () => {
  it('creates items on demand and reuses released items', () => {
    let next = 0;
    const pool = new ObjectPool(() => ({ id: ++next }));

    const first = pool.acquire();
    const second = pool.acquire();
    expect(first?.id).toBe(1);
    expect(second?.id).toBe(2);

    pool.release(first!);
    expect(pool.acquire()).toBe(first);
    expect(next).toBe(2);
  });

  it('resets released items and ignores double release', () => {
    const reset = vi.fn((item: { dirty: boolean }) => {
      item.dirty = false;
    });
    const pool = new ObjectPool(() => ({ dirty: true }), { reset });
    const item = pool.acquire()!;

    expect(pool.release(item)).toBe(true);
    expect(item.dirty).toBe(false);
    expect(reset).toHaveBeenCalledTimes(1);
    expect(pool.release(item)).toBe(false);
    expect(pool.size).toBe(1);
  });

  it('returns undefined when capacity is exhausted and no item is idle', () => {
    const pool = new ObjectPool(() => ({}), { maxSize: 1 });

    expect(pool.acquire()).toBeDefined();
    expect(pool.acquire()).toBeUndefined();
    expect(pool.size).toBe(0);
  });

  it('reuses capacity after release instead of growing past maxSize', () => {
    const pool = new ObjectPool(() => ({}), { maxSize: 1 });
    const item = pool.acquire()!;

    expect(pool.acquire()).toBeUndefined();
    pool.release(item);
    expect(pool.acquire()).toBe(item);
    expect(pool.maxSize).toBe(1);
  });

  it('clears idle items by resetting and dropping them', () => {
    const reset = vi.fn();
    let next = 0;
    const pool = new ObjectPool(() => ({ id: ++next }), { reset });
    const item = pool.acquire()!;
    pool.release(item);

    pool.clear();

    expect(pool.size).toBe(0);
    expect(pool.acquire()?.id).toBe(2);
  });

  it('rejects invalid capacity and missing factory', () => {
    expect(() => new ObjectPool(() => ({}), { maxSize: -1 })).toThrow();
    expect(() => new ObjectPool(() => ({}), { maxSize: 1.5 })).toThrow();
    expect(() => new ObjectPool(null as unknown as () => object)).toThrow();
  });
});
