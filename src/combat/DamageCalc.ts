import type { Rng } from '../utils/Rng';

/**
 * PRD damage formula: base = max(1, atk - def), scaled by a small
 * rng-driven variance factor, rounded, and clamped to at least 1.
 */
export function calcDamage(atk: number, def: number, rng: Rng, variance: number): number {
  if (!Number.isFinite(atk) || atk < 0) {
    throw new RangeError('Damage atk must be finite and non-negative.');
  }
  if (!Number.isFinite(def) || def < 0) {
    throw new RangeError('Damage def must be finite and non-negative.');
  }
  if (!Number.isFinite(variance) || variance < 0) {
    throw new RangeError('Damage variance must be finite and non-negative.');
  }
  const roll = rng.next();
  if (!Number.isFinite(roll) || roll < 0 || roll > 1) {
    throw new RangeError('Injected RNG must return values in [0, 1].');
  }
  const base = Math.max(1, atk - def);
  if (variance === 0) return base;
  const factor = 1 + (roll * 2 - 1) * variance;
  return Math.max(1, Math.round(base * factor));
}
