export interface Rng {
  /** Next value in [0, 1). */
  next(): number;
}

/** Deterministic mulberry32 PRNG; the same seed always yields the same sequence. */
export function createSeededRng(seed: number): Rng {
  if (!Number.isFinite(seed)) {
    throw new RangeError('RNG seed must be finite.');
  }
  let state = seed >>> 0;
  return {
    next(): number {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** Test/prototype RNG that cycles through fixed values. */
export function createStubRng(values: readonly number[]): Rng {
  if (values.length === 0) {
    throw new RangeError('Stub RNG requires at least one value.');
  }
  let index = 0;
  return {
    next(): number {
      const value = values[index % values.length]!;
      index += 1;
      return value;
    },
  };
}
