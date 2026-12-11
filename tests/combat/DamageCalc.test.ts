import { describe, expect, it } from 'vitest';
import { calcDamage } from '../../src/combat/DamageCalc';
import { createSeededRng, createStubRng } from '../../src/utils/Rng';

describe('calcDamage', () => {
  it('returns atk - def at the midpoint of the variance range', () => {
    expect(calcDamage(5, 1, createStubRng([0.5]), 0.1)).toBe(4);
  });

  it('scales by (1 + (rng*2 - 1) * variance) and rounds', () => {
    expect(calcDamage(5, 1, createStubRng([1]), 0.1)).toBe(4); // 4 * 1.1 = 4.4
    expect(calcDamage(5, 1, createStubRng([0]), 0.1)).toBe(4); // 4 * 0.9 = 3.6
    expect(calcDamage(10, 0, createStubRng([1]), 0.1)).toBe(11);
    expect(calcDamage(10, 0, createStubRng([0]), 0.1)).toBe(9);
  });

  it('ignores variance at 0 and returns the base damage', () => {
    expect(calcDamage(7, 2, createStubRng([0]), 0)).toBe(5);
    expect(calcDamage(7, 2, createStubRng([1]), 0)).toBe(5);
  });

  it('never deals less than 1, even when def meets or exceeds atk', () => {
    expect(calcDamage(1, 9, createStubRng([0]), 0.1)).toBe(1);
    expect(calcDamage(3, 3, createStubRng([1]), 0.5)).toBe(2);
  });

  it('is deterministic for the same injected rng sequence', () => {
    const first = calcDamage(12, 3, createSeededRng(42), 0.1);
    const second = calcDamage(12, 3, createSeededRng(42), 0.1);
    expect(first).toBe(second);
  });

  it('rejects invalid stats, variance, and out-of-range rng output', () => {
    expect(() => calcDamage(Number.NaN, 0, createStubRng([0.5]), 0.1)).toThrow();
    expect(() => calcDamage(5, -1, createStubRng([0.5]), 0.1)).toThrow();
    expect(() => calcDamage(5, 0, createStubRng([0.5]), -0.1)).toThrow();
    expect(() => calcDamage(5, 0, createStubRng([1.5]), 0.1)).toThrow();
    expect(() => calcDamage(5, 0, createStubRng([Number.NaN]), 0.1)).toThrow();
  });
});

describe('createSeededRng', () => {
  it('produces the same sequence for the same seed and values in [0, 1)', () => {
    const a = createSeededRng(1234);
    const b = createSeededRng(1234);
    for (let i = 0; i < 100; i += 1) {
      const value = a.next();
      expect(value).toBe(b.next());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('produces different sequences for different seeds', () => {
    const a = createSeededRng(1);
    const b = createSeededRng(2);
    const seqA = Array.from({ length: 8 }, () => a.next());
    const seqB = Array.from({ length: 8 }, () => b.next());
    expect(seqA).not.toEqual(seqB);
  });

  it('rejects non-finite seeds', () => {
    expect(() => createSeededRng(Number.NaN)).toThrow();
    expect(() => createSeededRng(Number.POSITIVE_INFINITY)).toThrow();
  });
});

describe('createStubRng', () => {
  it('cycles through the provided values', () => {
    const rng = createStubRng([0.25, 0.75]);
    expect([rng.next(), rng.next(), rng.next()]).toEqual([0.25, 0.75, 0.25]);
  });
});
