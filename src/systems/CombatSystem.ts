import {
  createAttackInstance,
  getAttackPhase,
  isAttackFinished,
  type AttackInstance,
} from '../combat/AttackInstance';
import { calcDamage } from '../combat/DamageCalc';
import type { AttackDef } from '../content/schema';
import type { EntityId } from '../ecs/Entity';
import type { Collider } from '../ecs/components/Collider';
import type { Combatant } from '../ecs/components/Combatant';
import type { Health } from '../ecs/components/Health';
import type { Knockback } from '../ecs/components/Knockback';
import type { PlayerControl } from '../ecs/components/PlayerControl';
import type { Transform } from '../ecs/components/Transform';
import type { World } from '../ecs/World';
import type { Rng } from '../utils/Rng';
import { intersects, rectCenter, type Rect } from '../utils/Rect';
import { hurtPlayerControl, killPlayerControl } from './PlayerControlSystem';

export interface CombatHitEvent {
  attackId: number;
  ownerId: EntityId;
  targetId: EntityId;
  damage: number;
  killed: boolean;
}

export interface CombatSystemDeps {
  rng: Rng;
  variance: number;
}

/** Knockback pushes decay over this window (ARCHITECT §11.7, provisional). */
export const KNOCKBACK_DURATION_MS = 150;

function colliderRect(world: World, entityId: EntityId): Rect | undefined {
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

export class CombatSystem {
  private attacks: AttackInstance[] = [];

  constructor(private readonly deps: CombatSystemDeps) {
    if (!Number.isFinite(deps.variance) || deps.variance < 0) {
      throw new RangeError('CombatSystem variance must be finite and non-negative.');
    }
  }

  get activeAttacks(): readonly AttackInstance[] {
    return this.attacks;
  }

  startAttack(
    world: World,
    ownerId: EntityId,
    def: AttackDef,
    nowMs: number,
  ): AttackInstance | null {
    const transform = world.get<Transform>(ownerId, 'transform');
    const combatant = world.get<Combatant>(ownerId, 'combatant');
    const ownerRect = colliderRect(world, ownerId);
    if (!transform || !combatant || !ownerRect) return null;
    const attack = createAttackInstance({
      ownerId,
      ownerTeam: combatant.team,
      def,
      facing: transform.facing,
      ownerRect,
      startedAtMs: nowMs,
    });
    this.attacks.push(attack);
    return attack;
  }

  /** Advance every live attack, resolve active-phase hits, prune finished attacks. */
  update(world: World, nowMs: number): CombatHitEvent[] {
    const events: CombatHitEvent[] = [];
    for (const attack of this.attacks) {
      attack.phase = getAttackPhase(attack, nowMs);
      if (attack.phase !== 'active') continue;
      const owner = world.get<Combatant>(attack.ownerId, 'combatant');
      if (!owner) continue;
      for (const target of world.query(['transform', 'collider', 'combatant', 'health'])) {
        if (target.id === attack.ownerId || attack.alreadyHit.has(target.id)) continue;
        const targetCombatant = target.components.get('combatant') as Combatant;
        if (targetCombatant.team === attack.ownerTeam) continue;
        const hurtbox = colliderRect(world, target.id);
        if (!hurtbox || !intersects(attack.hitbox, hurtbox)) continue;
        attack.alreadyHit.add(target.id);
        if (nowMs < targetCombatant.invulnerableUntilMs) continue;

        const health = target.components.get('health') as Health;
        const damage = calcDamage(
          owner.atk + attack.def.power,
          targetCombatant.def,
          this.deps.rng,
          this.deps.variance,
        );
        health.hp = Math.max(0, health.hp - damage);
        const killed = health.hp <= 0;
        events.push({
          attackId: attack.id,
          ownerId: attack.ownerId,
          targetId: target.id,
          damage,
          killed,
        });
        this.applyKnockback(world, attack, target.id, nowMs);
        const control = world.get<PlayerControl>(target.id, 'playerControl');
        if (control) {
          if (killed) killPlayerControl(control);
          else hurtPlayerControl(control, nowMs);
        }
      }
    }
    this.attacks = this.attacks.filter((attack) => !isAttackFinished(attack, nowMs));
    return events;
  }

  private applyKnockback(
    world: World,
    attack: AttackInstance,
    targetId: EntityId,
    nowMs: number,
  ): void {
    const targetRect = colliderRect(world, targetId);
    if (!targetRect || attack.def.knockbackPx <= 0) return;
    const ownerRect = colliderRect(world, attack.ownerId);
    const from = ownerRect ? rectCenter(ownerRect) : rectCenter(attack.hitbox);
    const to = rectCenter(targetRect);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    const speed = attack.def.knockbackPx / (KNOCKBACK_DURATION_MS / 1000);
    const knockback: Knockback =
      length > 0
        ? {
            velocityX: (dx / length) * speed,
            velocityY: (dy / length) * speed,
            endsAtMs: nowMs + KNOCKBACK_DURATION_MS,
          }
        : { velocityX: 0, velocityY: speed, endsAtMs: nowMs + KNOCKBACK_DURATION_MS };
    const existing = world.get<Knockback>(targetId, 'knockback');
    if (existing) {
      existing.velocityX = knockback.velocityX;
      existing.velocityY = knockback.velocityY;
      existing.endsAtMs = knockback.endsAtMs;
    } else {
      world.add<Knockback>(targetId, 'knockback', knockback);
    }
  }
}
