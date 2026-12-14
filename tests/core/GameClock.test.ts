import { describe, expect, it } from 'vitest';
import { GameClock } from '../../src/core/GameClock';

describe('GameClock', () => {
  it('starts at the configured time and advances deterministically', () => {
    const clock = new GameClock({ startTimeMs: 100, dayLengthMs: 1000 });

    clock.advance(25);

    expect(clock.elapsedMs).toBe(25);
    expect(clock.timeOfDayMs).toBe(125);
  });

  it('wraps time of day at the configured day length', () => {
    const clock = new GameClock({ startTimeMs: 900, dayLengthMs: 1000 });

    clock.advance(150);

    expect(clock.timeOfDayMs).toBe(50);
  });

  it('does not change for zero delta', () => {
    const clock = new GameClock({ startTimeMs: 25, dayLengthMs: 100 });
    clock.advance(0);
    expect(clock.elapsedMs).toBe(0);
    expect(clock.timeOfDayMs).toBe(25);
  });

  it('counts in-game days from elapsed time', () => {
    const clock = new GameClock({ startTimeMs: 0, dayLengthMs: 1000 });
    expect(clock.day).toBe(1);
    clock.advance(999);
    expect(clock.day).toBe(1);
    clock.advance(1);
    expect(clock.day).toBe(2);
    expect(clock.timeOfDayMs).toBe(0);
  });

  it('rejects negative and non-finite time advances', () => {
    const clock = new GameClock({ startTimeMs: 0, dayLengthMs: 100 });
    expect(() => clock.advance(-1)).toThrow(RangeError);
    expect(() => clock.advance(Number.NaN)).toThrow(RangeError);
    expect(clock.elapsedMs).toBe(0);
  });
});
