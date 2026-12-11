import type { CombatConfig } from '../content/schema';
import type { EntityId } from '../ecs/Entity';
import type { Collider } from '../ecs/components/Collider';
import { createEnemyAiState, type EnemyAi } from '../ecs/components/EnemyAi';
import { KNOCKBACK_DURATION_MS, type Knockback } from '../ecs/components/Knockback';
import type { Mover } from '../ecs/components/Mover';
import type { Transform } from '../ecs/components/Transform';
import type { World } from '../ecs/World';
import type { BufferedPress } from '../input/InputBuffer';
import { rectCenter } from '../utils/Rect';
import { cancelAttack, type AttackInstance } from './AttackInstance';
import { queryThreats } from './ThreatEvaluator';

export interface ParryResult {
  parried: boolean;
  attackerIds: EntityId[];
}

function colliderRectOf(world: World, entityId: EntityId) {
  const transform = world.get<Transform>(entityId, 'transform');
  const collider = world.get<Collider>(entityId, 'collider');
  if (!transform || !collider) return undefined;
  return {
    x: transform.x + collider.offsetX,
    y: transform.y + collider.offsetY,
    width: collider.width,
    height: collider.height,
  };
}

function setKnockback(
  world: World,
  targetId: EntityId,
  from: { x: number; y: number },
  nowMs: number,
  knockbackPx: number,
): void {
  const rect = colliderRectOf(world, targetId);
  if (!rect) return;
  const to = rectCenter(rect);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const speed = knockbackPx / (KNOCKBACK_DURATION_MS / 1000);
  const velocity =
    length > 0
      ? { velocityX: (dx / length) * speed, velocityY: (dy / length) * speed }
      : { velocityX: 0, velocityY: -speed };
  const knockback: Knockback = { ...velocity, endsAtMs: nowMs + KNOCKBACK_DURATION_MS };
  const existing = world.get<Knockback>(targetId, 'knockback');
  if (existing) Object.assign(existing, knockback);
  else world.add<Knockback>(targetId, 'knockback', knockback);
  const mover = world.get<Mover>(targetId, 'mover');
  if (mover) {
    mover.velocityX = 0;
    mover.velocityY = 0;
  }
}

/**
 * Resolve a buffered attack press against the parry window (ARCHITECT §11.6).
 * Every qualifying enemy attack is cancelled, its owner is knocked back away
 * from the player and staggered. Returns the attackers that were parried.
 */
export function resolveParry(
  world: World,
  playerId: EntityId,
  press: BufferedPress,
  nowMs: number,
  parryConfig: CombatConfig['parry'],
  attacks: Iterable<AttackInstance>,
): ParryResult {
  const { windowMs, knockbackPx, enemyStaggerMs } = parryConfig;
  if (
    ![windowMs, knockbackPx, enemyStaggerMs].every(Number.isFinite) ||
    windowMs < 0 ||
    knockbackPx < 0 ||
    enemyStaggerMs <= 0
  ) {
    throw new RangeError('Parry config must be finite and valid.');
  }
  const hurtbox = colliderRectOf(world, playerId);
  if (!hurtbox) return { parried: false, attackerIds: [] };
  const threats = queryThreats(attacks, hurtbox, 'player', press.pressedAtMs, windowMs);
  if (threats.length === 0) return { parried: false, attackerIds: [] };

  const playerCenter = rectCenter(hurtbox);
  const attackerIds: EntityId[] = [];
  for (const { attack } of threats) {
    cancelAttack(attack);
    if (!attackerIds.includes(attack.ownerId)) attackerIds.push(attack.ownerId);
    setKnockback(world, attack.ownerId, playerCenter, nowMs, knockbackPx);

    let ai = world.get<EnemyAi>(attack.ownerId, 'enemyAi');
    if (!ai) {
      const ownerTransform = world.get<Transform>(attack.ownerId, 'transform');
      ai = createEnemyAiState(ownerTransform?.x ?? 0, ownerTransform?.y ?? 0);
      world.add(attack.ownerId, 'enemyAi', ai);
    }
    if (ai.state !== 'dead') {
      ai.state = 'stagger';
      ai.stateEndsAtMs = nowMs + enemyStaggerMs;
    }
  }
  return { parried: true, attackerIds };
}
