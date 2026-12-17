import { describe, it, expect } from 'vitest';
import { calcDamage, parryRiposte } from '@/combat/DamageCalc';
import { Rng } from '@/utils/math';

describe('calcDamage', () => {
  it('minimal 1 saat defense lebih besar dari attack', () => {
    const rng = new Rng(1);
    expect(calcDamage(2, 10, rng, 0.1)).toBe(1);
    expect(calcDamage(5, 5, rng, 0.1)).toBe(1);
  });
  it('mengikuti max(1, atk - def) dengan variasi dalam batas', () => {
    const rng = new Rng(42);
    for (let i = 0; i < 200; i++) {
      const d = calcDamage(10, 2, rng, 0.1);
      expect(d).toBeGreaterThanOrEqual(7);
      expect(d).toBeLessThanOrEqual(9);
    }
  });
  it('variance 0 bersifat deterministik', () => {
    const rng = new Rng(7);
    expect(calcDamage(10, 2, rng, 0)).toBe(8);
  });
});

describe('parryRiposte', () => {
  it('menambahkan bonus 30% pada damage normal', () => {
    expect(parryRiposte(10, 0.3)).toBe(13);
  });
  it('bonus 0 memakai damage normal', () => {
    expect(parryRiposte(7, 0)).toBe(7);
  });
  it('selalu minimal 1', () => {
    expect(parryRiposte(1, 0)).toBe(1);
    expect(parryRiposte(0, 0.3)).toBe(1);
  });
});
