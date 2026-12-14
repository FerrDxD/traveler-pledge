import { describe, expect, it } from 'vitest';
import { REDUCED_SHAKE_FACTOR, screenShakeOffset } from '../../src/ui/screenShake';

describe('screenShakeOffset', () => {
  it('is zero before the shake starts and after it ends', () => {
    expect(screenShakeOffset(0, 100, 200, 4)).toEqual({ x: 0, y: 0 });
    expect(screenShakeOffset(300, 100, 200, 4)).toEqual({ x: 0, y: 0 });
    expect(screenShakeOffset(100, 100, 0, 4)).toEqual({ x: 0, y: 0 });
    expect(screenShakeOffset(100, 100, 200, 0)).toEqual({ x: 0, y: 0 });
  });

  it('is deterministic for a given simulation time', () => {
    const first = screenShakeOffset(150, 100, 200, 6);
    const second = screenShakeOffset(150, 100, 200, 6);
    expect(first).toEqual(second);
    expect(first.x).not.toBe(0);
  });

  it('decays toward zero as the shake expires', () => {
    const early = screenShakeOffset(110, 100, 200, 8);
    const late = screenShakeOffset(290, 100, 200, 8);
    expect(Math.abs(early.x) + Math.abs(early.y)).toBeGreaterThan(
      Math.abs(late.x) + Math.abs(late.y),
    );
  });

  it('keeps a quarter of the amplitude when reduced motion is requested', () => {
    expect(REDUCED_SHAKE_FACTOR).toBe(0.25);
    const full = screenShakeOffset(150, 100, 200, 8);
    const reduced = screenShakeOffset(150, 100, 200, 8 * REDUCED_SHAKE_FACTOR);
    expect(Math.abs(reduced.x)).toBeLessThanOrEqual(Math.abs(full.x) + 1);
    expect(Math.abs(reduced.y)).toBeLessThanOrEqual(Math.abs(full.y) + 1);
  });
});
