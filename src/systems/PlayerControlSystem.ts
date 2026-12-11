import { resolveParry } from '../combat/Parry';
import { applyStatus } from '../combat/StatusEffects';
import { queryThreats } from '../combat/ThreatEvaluator';
import type { AttackInstance } from '../combat/AttackInstance';
import type { AttackDef, CombatConfig, StatusEffectDef } from '../content/schema';
import type { CombatSystem } from './CombatSystem';
import type { EntityId } from '../ecs/Entity';
import type { Collider } from '../ecs/components/Collider';
import type { Combatant } from '../ecs/components/Combatant';
import { KNOCKBACK_DURATION_MS, type Knockback } from '../ecs/components/Knockback';
import type { Mover } from '../ecs/components/Mover';
import type { PlayerControl } from '../ecs/components/PlayerControl';
import type { Stamina } from '../ecs/components/Stamina';
import { createStatusEffects, type StatusEffects } from '../ecs/components/StatusEffects';
import type { Transform } from '../ecs/components/Transform';
import type { World } from '../ecs/World';
import type { BufferedPress } from '../input/InputBuffer';

export interface PerfectDodgeResult {
  dashed: boolean;
  perfect: boolean;
  enemiesSlowed: number;
}

export interface AttackPressResult {
  parried: boolean;
  startedAttack: boolean;
  attackerIds: EntityId[];
}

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

  startAttack(
    world: World,
    playerId: EntityId,
    nowMs: number,
    durationMs: number,
    options: { parry?: boolean; attackDefId?: string } = {},
  ): boolean {
    const control = world.get<PlayerControl>(playerId, 'playerControl');
    if (!control || !canAct(control) || !validTiming(nowMs, durationMs)) return false;
    control.mode = 'attack';
    control.modeEndsAtMs = nowMs + durationMs;
    control.parry = options.parry ?? false;
    control.attackDefId = options.attackDefId;
    return true;
  }

  /**
   * Buffered attack press (ARCHITECT §11.6): inside the parry window this
   * parries instead of attacking; otherwise it starts the weapon attack.
   */
  tryAttackPress(
    world: World,
    playerId: EntityId,
    press: BufferedPress,
    nowMs: number,
    config: CombatConfig,
    attacks: Iterable<AttackInstance>,
    weaponDef: AttackDef,
    combat: CombatSystem,
  ): AttackPressResult {
    const rejected: AttackPressResult = { parried: false, startedAttack: false, attackerIds: [] };
    const control = world.get<PlayerControl>(playerId, 'playerControl');
    if (!control || !canAct(control)) return rejected;
    const totalDurationMs = weaponDef.windupMs + weaponDef.activeMs + weaponDef.recoveryMs;
    if (!Number.isFinite(totalDurationMs) || totalDurationMs < 0) {
      throw new RangeError(
        `Weapon attack "${weaponDef.id}" timings must be finite and non-negative.`,
      );
    }

    const parry = resolveParry(world, playerId, press, nowMs, config.parry, attacks);
    if (parry.parried) {
      this.startAttack(world, playerId, nowMs, totalDurationMs, {
        parry: true,
        attackDefId: weaponDef.id,
      });
      return { parried: true, startedAttack: false, attackerIds: parry.attackerIds };
    }

    const instance = combat.startAttack(world, playerId, weaponDef, nowMs);
    if (!instance) return rejected;
    this.startAttack(world, playerId, nowMs, totalDurationMs, { attackDefId: weaponDef.id });
    return { parried: false, startedAttack: true, attackerIds: [] };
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
    return this.performDash(world, playerId, press, nowMs, config, moveInput, false);
  }

  private canDash(
    world: World,
    playerId: EntityId,
    press: BufferedPress,
    staminaCost: number,
  ): boolean {
    const control = world.get<PlayerControl>(playerId, 'playerControl');
    const stamina = world.get<Stamina>(playerId, 'stamina');
    if (!control || !stamina || !canAct(control)) return false;
    if (!Number.isFinite(press.pressedAtMs) || press.pressedAtMs < 0) return false;
    if (press.pressedAtMs < control.dashReadyAtMs) return false;
    return Number.isFinite(stamina.value) && stamina.value >= staminaCost;
  }

  private performDash(
    world: World,
    playerId: EntityId,
    press: BufferedPress,
    nowMs: number,
    config: CombatConfig['dash'],
    moveInput: PlayerMoveInput,
    perfect: boolean,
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
    if (!control || !stamina || !this.canDash(world, playerId, press, staminaCost)) return false;

    const direction = dashDirection(world, playerId, moveInput);
    const speed = distancePx / (durationMs / 1000);
    const velocity = { velocityX: direction.x * speed, velocityY: direction.y * speed };
    if (!this.startDash(world, playerId, nowMs, durationMs, perfect, velocity)) return false;
    stamina.value -= staminaCost;
    control.dashReadyAtMs = press.pressedAtMs + cooldownMs;
    const mover = world.get<Mover>(playerId, 'mover');
    if (mover) {
      mover.velocityX = velocity.velocityX;
      mover.velocityY = velocity.velocityY;
    }
    return true;
  }

  /**
   * Dash press judged against enemy threats (ARCHITECT §11.5): a qualifying
   * press inside the perfect-dodge window and off cooldown becomes a perfect
   * dodge — iframes from press time, engaged enemies slowed (stack rule from
   * data), 15s-class cooldown from press time. Otherwise a plain dash.
   */
  tryPerfectDodge(
    world: World,
    playerId: EntityId,
    press: BufferedPress,
    nowMs: number,
    config: CombatConfig,
    moveInput: PlayerMoveInput,
    attacks: Iterable<AttackInstance>,
    engagedEnemyIds: readonly EntityId[],
    statusesById: ReadonlyMap<string, StatusEffectDef>,
  ): PerfectDodgeResult {
    const { perfectDodge } = config;
    if (
      ![
        perfectDodge.windowMs,
        perfectDodge.iframesMs,
        perfectDodge.cooldownMs,
        perfectDodge.slow.durationMs,
      ].every(Number.isFinite) ||
      perfectDodge.windowMs < 0 ||
      perfectDodge.iframesMs < 0 ||
      perfectDodge.cooldownMs < 0 ||
      perfectDodge.slow.durationMs <= 0
    ) {
      throw new RangeError('Perfect dodge config must be finite and valid.');
    }
    const rejected: PerfectDodgeResult = { dashed: false, perfect: false, enemiesSlowed: 0 };
    const control = world.get<PlayerControl>(playerId, 'playerControl');
    const transform = world.get<Transform>(playerId, 'transform');
    const collider = world.get<Collider>(playerId, 'collider');
    if (!control || !transform || !collider) return rejected;
    if (!this.canDash(world, playerId, press, config.dash.staminaCost)) return rejected;

    const hurtbox = {
      x: transform.x + collider.offsetX,
      y: transform.y + collider.offsetY,
      width: collider.width,
      height: collider.height,
    };
    const threats = queryThreats(
      attacks,
      hurtbox,
      'player',
      press.pressedAtMs,
      perfectDodge.windowMs,
    );
    const perfect = threats.length > 0 && press.pressedAtMs >= control.perfectDodgeReadyAtMs;

    const slowDef = perfect ? statusesById.get(perfectDodge.slow.statusId) : undefined;
    if (perfect && engagedEnemyIds.length > 0 && !slowDef) {
      throw new Error(`Unknown perfect-dodge slow status "${perfectDodge.slow.statusId}".`);
    }

    if (!this.performDash(world, playerId, press, nowMs, config.dash, moveInput, perfect))
      return rejected;
    if (!perfect) return { dashed: true, perfect: false, enemiesSlowed: 0 };

    const combatant = world.get<Combatant>(playerId, 'combatant');
    if (combatant) combatant.invulnerableUntilMs = press.pressedAtMs + perfectDodge.iframesMs;
    control.perfectDodgeReadyAtMs = press.pressedAtMs + perfectDodge.cooldownMs;

    let enemiesSlowed = 0;
    if (slowDef) {
      for (const enemyId of new Set(engagedEnemyIds)) {
        const effects = world.get<StatusEffects>(enemyId, 'statusEffects') ?? createStatusEffects();
        if (!world.has(enemyId, 'statusEffects')) world.add(enemyId, 'statusEffects', effects);
        if (applyStatus(effects.active, slowDef, nowMs, perfectDodge.slow.durationMs))
          enemiesSlowed += 1;
      }
    }
    return { dashed: true, perfect: true, enemiesSlowed };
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
      control.attackDefId = undefined;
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
