import type { EntityId } from '../ecs/Entity';
import type { PlayerControl } from '../ecs/components/PlayerControl';
import type { World } from '../ecs/World';

/** Provisional hurt stun duration; tune after the combat prototype is playable. */
export const DEFAULT_HURT_DURATION_MS = 300;

export interface PlayerMoveInput {
  x: number;
  y: number;
}

export function canAct(control: PlayerControl): boolean {
  return control.mode === 'idle' || control.mode === 'move';
}

/** Apply hurt to a control state following the ARCHITECT state diagram. Returns whether it applied. */
export function hurtPlayerControl(
  control: PlayerControl,
  nowMs: number,
  durationMs = DEFAULT_HURT_DURATION_MS,
): boolean {
  if (control.mode !== 'idle' && control.mode !== 'move' && control.mode !== 'attack') return false;
  control.mode = 'hurt';
  control.modeEndsAtMs = nowMs + durationMs;
  control.perfect = false;
  control.parry = false;
  return true;
}

export function killPlayerControl(control: PlayerControl): void {
  control.mode = 'dead';
  control.perfect = false;
  control.parry = false;
}

export class PlayerControlSystem {
  constructor(private readonly hurtDurationMs = DEFAULT_HURT_DURATION_MS) {
    if (!Number.isFinite(hurtDurationMs) || hurtDurationMs < 0) {
      throw new RangeError('Hurt duration must be finite and non-negative.');
    }
  }

  canAct(control: PlayerControl): boolean {
    return canAct(control);
  }

  startAttack(world: World, playerId: EntityId, nowMs: number, durationMs: number): boolean {
    const control = world.get<PlayerControl>(playerId, 'playerControl');
    if (!control || !canAct(control) || !validTiming(nowMs, durationMs)) return false;
    control.mode = 'attack';
    control.modeEndsAtMs = nowMs + durationMs;
    control.parry = false;
    return true;
  }

  startDash(
    world: World,
    playerId: EntityId,
    nowMs: number,
    durationMs: number,
    perfect = false,
  ): boolean {
    const control = world.get<PlayerControl>(playerId, 'playerControl');
    if (!control || !canAct(control) || !validTiming(nowMs, durationMs)) return false;
    control.mode = 'dash';
    control.modeEndsAtMs = nowMs + durationMs;
    control.perfect = perfect;
    return true;
  }

  startHurt(world: World, playerId: EntityId, nowMs: number): boolean {
    const control = world.get<PlayerControl>(playerId, 'playerControl');
    if (!control || !Number.isFinite(nowMs) || nowMs < 0) return false;
    return hurtPlayerControl(control, nowMs, this.hurtDurationMs);
  }

  kill(world: World, playerId: EntityId): void {
    const control = world.get<PlayerControl>(playerId, 'playerControl');
    if (control) killPlayerControl(control);
  }

  update(world: World, playerId: EntityId, nowMs: number, moveInput: PlayerMoveInput): void {
    const control = world.get<PlayerControl>(playerId, 'playerControl');
    if (!control || !Number.isFinite(nowMs)) return;
    if (control.mode === 'dead') return;

    const timed = control.mode === 'attack' || control.mode === 'dash' || control.mode === 'hurt';
    if (timed && nowMs >= control.modeEndsAtMs) {
      control.mode = 'idle';
      control.perfect = false;
      control.parry = false;
    }
    if (control.mode === 'idle' || control.mode === 'move') {
      const moving =
        Number.isFinite(moveInput.x) &&
        Number.isFinite(moveInput.y) &&
        (moveInput.x !== 0 || moveInput.y !== 0);
      control.mode = moving ? 'move' : 'idle';
    }
  }
}

function validTiming(nowMs: number, durationMs: number): boolean {
  return Number.isFinite(nowMs) && nowMs >= 0 && Number.isFinite(durationMs) && durationMs >= 0;
}
