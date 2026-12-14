import { describe, expect, it } from 'vitest';
import { InputBuffer } from '../../src/input/InputBuffer';
import {
  createPlayerControlState,
  type PlayerControl,
} from '../../src/ecs/components/PlayerControl';
import { createStatusEffects, type StatusEffects } from '../../src/ecs/components/StatusEffects';
import {
  resetInputBuffer,
  resetPlayerTransientState,
  resetStatusEffects,
} from '../../src/save/resetTransient';
import { GameClock } from '../../src/core/GameClock';

describe('transient state reset', () => {
  it('returns the player to an idle, ready state', () => {
    const control: PlayerControl = {
      ...createPlayerControlState(),
      mode: 'dash',
      modeEndsAtMs: 5000,
      dashReadyAtMs: 9000,
      perfectDodgeReadyAtMs: 12000,
      perfect: true,
      parry: true,
      attackDefId: 'attack_player_slash',
      dashVelocityX: 120,
      dashVelocityY: -80,
    };

    resetPlayerTransientState(control, 3000);

    expect(control).toEqual({
      mode: 'idle',
      modeEndsAtMs: 0,
      dashReadyAtMs: 3000,
      perfectDodgeReadyAtMs: 3000,
      perfect: false,
      parry: false,
      attackDefId: undefined,
      dashVelocityX: 0,
      dashVelocityY: 0,
    });
  });

  it('drops active status effects', () => {
    const effects: StatusEffects = createStatusEffects();
    effects.active.push(
      { defId: 'status_slow', endsAtMs: 900, nextTickAtMs: 900 },
      { defId: 'status_poison', endsAtMs: 500, nextTickAtMs: 250 },
    );

    resetStatusEffects(effects);

    expect(effects.active).toEqual([]);
    expect(resetStatusEffects(undefined)).toBeUndefined();
  });

  it('clears buffered presses so they cannot fire from before the load', () => {
    const buffer = new InputBuffer();
    buffer.push('attack', 100);
    buffer.push('dash', 120);

    resetInputBuffer(buffer);

    expect(buffer.consume('attack', 130, 100)).toBeUndefined();
    expect(resetInputBuffer(undefined)).toBeUndefined();
  });
});

describe('GameClock.restore', () => {
  it('restores the day and time of day', () => {
    const clock = new GameClock({ startTimeMs: 21 * 60 * 60 * 1000, dayLengthMs: 1000 });

    clock.restore({ day: 3, timeOfDayMs: 250 });

    expect(clock.day).toBe(3);
    expect(clock.timeOfDayMs).toBe(250);
  });

  it('clamps an unusable day to 1 and wraps the time of day', () => {
    const clock = new GameClock({ startTimeMs: 0, dayLengthMs: 1000 });
    clock.restore({ day: 0, timeOfDayMs: 2500 });
    expect(clock.day).toBe(1);
    expect(clock.timeOfDayMs).toBe(500);
  });
});