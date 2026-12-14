import type { PlayerControl } from '../ecs/components/PlayerControl';
import type { StatusEffects } from '../ecs/components/StatusEffects';
import type { InputBuffer } from '../input/InputBuffer';

/**
 * Transient state is never saved (ARCHITECT §14.1) and must be reset on load:
 * cooldowns (dash and perfect dodge), active statuses, in-flight attack state,
 * and any buffered input press. Without this a load could inherit an iframe,
 * a poison tick, or a dash that fires from a key pressed before the load.
 *
 * These helpers are pure and PixiJS-free so the reset rules are testable
 * without a running world.
 */

/** Resets the player's action state: idle, no dash/parry in progress. */
export function resetPlayerTransientState(control: PlayerControl, nowMs: number): void {
  control.mode = 'idle';
  control.modeEndsAtMs = 0;
  // Cooldowns are ready rather than elapsed, so a loaded save is never
  // punished for a dodge spent before the save.
  control.dashReadyAtMs = nowMs;
  control.perfectDodgeReadyAtMs = nowMs;
  control.perfect = false;
  control.parry = false;
  control.attackDefId = undefined;
  control.dashVelocityX = 0;
  control.dashVelocityY = 0;
}

/** Drops every active status effect (slow, poison) on an entity. */
export function resetStatusEffects(effects: StatusEffects | undefined): void {
  if (!effects) return;
  effects.active.length = 0;
}

/** Clears buffered presses so they cannot fire from before the load. */
export function resetInputBuffer(buffer: InputBuffer | undefined): void {
  if (!buffer) return;
  buffer.clear();
}