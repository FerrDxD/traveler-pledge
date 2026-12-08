import { describe, expect, it } from 'vitest';
import { GameLoop, STEP_MS } from '../../src/core/GameLoop';

describe('GameLoop', () => {
  it('does not update before a fixed step but renders once with the remainder alpha', () => {
    const updates: number[] = [];
    const alphas: number[] = [];
    const loop = new GameLoop(
      (dt) => updates.push(dt),
      (alpha) => alphas.push(alpha),
    );

    loop.tick(STEP_MS / 2);

    expect(updates).toEqual([]);
    expect(alphas).toEqual([0.5]);
  });

  it('updates once per fixed step and advances simulation time deterministically', () => {
    const times: number[] = [];
    const loop = new GameLoop(
      (_dt, simTimeMs) => times.push(simTimeMs),
      () => {},
    );

    loop.tick(STEP_MS * 2.5);

    expect(times).toEqual([STEP_MS, STEP_MS * 2]);
    expect(loop.simTimeMs).toBe(STEP_MS * 2);
  });

  it('caps long frame deltas and treats negative deltas as zero', () => {
    let updates = 0;
    const loop = new GameLoop(
      () => updates++,
      () => {},
    );

    loop.tick(1000);
    expect(updates).toBe(15);
    loop.tick(-100);
    expect(updates).toBe(15);
  });

  it('renders once per tick with alpha in the range [0, 1)', () => {
    const alphas: number[] = [];
    const loop = new GameLoop(
      () => {},
      (alpha) => alphas.push(alpha),
    );

    loop.tick(STEP_MS * 5);
    loop.tick(STEP_MS * 0.25);

    expect(alphas).toHaveLength(2);
    expect(alphas.every((alpha) => alpha >= 0 && alpha < 1)).toBe(true);
  });
});
