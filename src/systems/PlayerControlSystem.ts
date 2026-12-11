import type { CombatConfig } from '../content/schema';
import type { EntityId } from '../ecs/Entity';
import { KNOCKBACK_DURATION_MS, type Knockback } from '../ecs/components/Knockback';
import type { Mover } from '../ecs/components/Mover';
import type { PlayerControl } from '../ecs/components/PlayerControl';
import type { Stamina } from '../ecs/components/Stamina';
import type { Transform } from '../ecs/components/Transform';
import type { World } from '../ecs/World';
import type { BufferedPress } from '../input/InputBuffer';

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
    velocity: { velocityX: number; velocityY: number } = { velocityX: 0, velocityY: 0 },
  ): boolean {
    const control = world.get<PlayerControl>(playerId, 'playerControl');
    if (!control || !canAct(control) || !validTiming(nowMs, durationMs)) return false;
    control.mode = 'dash';
    control.modeEndsAtMs = nowMs + durationMs;
    control.perfect = perfect;
    control.dashVelocityX = velocity.velocityX;
    control.dashVelocityY = velocity.velocityY;
    return true;
  }

  /**
   * Buffered dash press (ARCHITECT §11.5): cooldown readiness is judged at
   * the press timestamp, stamina is charged on execution. No passive stamina
   * regeneration is defined in the current content data, so none is invented.
   */
  tryDash(
    world: World,
    playerId: EntityId,
    press: BufferedPress,
    nowMs: number,
    config: CombatConfig['dash'],
    moveInput: PlayerMoveInput,
  ): boolean {
    const { distancePx, durationMs, staminaCost, cooldownMs } = config;
    if (
      ![distancePx, durationMs, staminaCost, cooldownMs].every(Number.isFinite) ||
      distancePx <= 0 ||
      durationMs <= 0 ||
      staminaCost < 0 ||
      cooldownMs < 0
    ) {
      throw new RangeError('Dash config must be finite and valid.');
    }
    const control = world.get<PlayerControl>(playerId, 'playerControl');
    const stamina = world.get<Stamina>(playerId, 'stamina');
    if (!control || !stamina || !canAct(control)) return false;
    if (!Number.isFinite(press.pressedAtMs) || press.pressedAtMs < 0) return false;
    if (press.pressedAtMs < control.dashReadyAtMs) return false;
    if (!Number.isFinite(stamina.value) || stamina.value < staminaCost) return false;

    const direction = dashDirection(world, playerId, moveInput);
    const speed = distancePx / (durationMs / 1000);
    const velocity = { velocityX: direction.x * speed, velocityY: direction.y * speed };
    if (!this.startDash(world, playerId, nowMs, durationMs, false, velocity)) return false;
    stamina.value -= staminaCost;
    control.dashReadyAtMs = press.pressedAtMs + cooldownMs;
    const mover = world.get<Mover>(playerId, 'mover');
    if (mover) {
      mover.velocityX = velocity.velocityX;
      mover.velocityY = velocity.velocityY;
    }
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
    if (control.mode === 'dead') {
      const mover = world.get<Mover>(playerId, 'mover');
      if (mover) {
        mover.velocityX = 0;
        mover.velocityY = 0;
      }
      return;
    }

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
    this.applyVelocityOverride(world, playerId, control, nowMs);
  }

  /** Attack/dash/hurt/dead own the mover velocity; idle/move leave it to MovementSystem. */
  private applyVelocityOverride(
    world: World,
    playerId: EntityId,
    control: PlayerControl,
    nowMs: number,
  ): void {
    const mover = world.get<Mover>(playerId, 'mover');
    if (!mover) return;
    if (control.mode === 'attack' || control.mode === 'dead') {
      mover.velocityX = 0;
      mover.velocityY = 0;
    } else if (control.mode === 'dash') {
      mover.velocityX = control.dashVelocityX;
      mover.velocityY = control.dashVelocityY;
    } else if (control.mode === 'hurt') {
      const knockback = world.get<Knockback>(playerId, 'knockback');
      if (knockback && nowMs < knockback.endsAtMs) {
        const factor = Math.max(
          0,
          Math.min(1, (knockback.endsAtMs - nowMs) / KNOCKBACK_DURATION_MS),
        );
        mover.velocityX = knockback.velocityX * factor;
        mover.velocityY = knockback.velocityY * factor;
      } else {
        mover.velocityX = 0;
        mover.velocityY = 0;
      }
    }
  }
}

function dashDirection(
  world: World,
  playerId: EntityId,
  moveInput: PlayerMoveInput,
): { x: number; y: number } {
  if (
    Number.isFinite(moveInput.x) &&
    Number.isFinite(moveInput.y) &&
    (moveInput.x !== 0 || moveInput.y !== 0)
  ) {
    const length = Math.hypot(moveInput.x, moveInput.y);
    return { x: moveInput.x / length, y: moveInput.y / length };
  }
  const facing = world.get<Transform>(playerId, 'transform')?.facing ?? 'down';
  switch (facing) {
    case 'right':
      return { x: 1, y: 0 };
    case 'left':
      return { x: -1, y: 0 };
    case 'up':
      return { x: 0, y: -1 };
    case 'down':
      return { x: 0, y: 1 };
  }
}

function validTiming(nowMs: number, durationMs: number): boolean {
  return Number.isFinite(nowMs) && nowMs >= 0 && Number.isFinite(durationMs) && durationMs >= 0;
}
