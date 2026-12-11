import type { AttackDef, EnemyDef } from '../content/schema';
import type { EntityId } from '../ecs/Entity';
import type { EnemyAi } from '../ecs/components/EnemyAi';
import type { Health } from '../ecs/components/Health';
import { KNOCKBACK_DURATION_MS, type Knockback } from '../ecs/components/Knockback';
import type { Mover } from '../ecs/components/Mover';
import type { PlayerControl } from '../ecs/components/PlayerControl';
import type { Transform } from '../ecs/components/Transform';
import type { World } from '../ecs/World';
import type { CombatSystem } from './CombatSystem';
import type { StatusEffectSystem } from './StatusEffectSystem';

/** Provisional patrol offsets around home and idle pause; enemy content has no patrol data yet. */
export const PATROL_OFFSETS: readonly { x: number; y: number }[] = [
  { x: 0, y: 0 },
  { x: 48, y: 0 },
  { x: 48, y: 32 },
  { x: 0, y: 32 },
];
export const IDLE_PAUSE_MS = 800;
const DEAGGRO_FACTOR = 1.5;

export interface EnemyAISystemDeps {
  combat: CombatSystem;
  enemyDefs: ReadonlyMap<string, EnemyDef>;
  attackDefs: ReadonlyMap<string, AttackDef>;
  statuses?: StatusEffectSystem;
}

const ENGAGED_STATES: ReadonlySet<EnemyAi['state']> = new Set([
  'chase',
  'windup',
  'attack',
  'recover',
  'stagger',
]);

/** ARCHITECT §11.5: engaged means targeting the player in a combat state, not merely nearby. */
export function isEngaged(ai: EnemyAi, playerId: EntityId): boolean {
  return ai.targetId === playerId && ENGAGED_STATES.has(ai.state);
}

export function getEngagedEnemyIds(world: World, playerId: EntityId): EntityId[] {
  return world
    .query(['enemyAi'])
    .filter((entity) => isEngaged(entity.components.get('enemyAi') as EnemyAi, playerId))
    .map((entity) => entity.id);
}

function centerOf(transform: Transform): { x: number; y: number } {
  return { x: transform.x + 8, y: transform.y + 12 };
}

export class EnemyAISystem {
  constructor(private readonly deps: EnemyAISystemDeps) {}

  update(world: World, nowMs: number, playerId: EntityId): void {
    if (!Number.isFinite(nowMs) || nowMs < 0) return;
    for (const entity of world.query(['enemyAi', 'transform', 'mover'])) {
      this.updateEnemy(world, entity.id, nowMs, playerId);
    }
  }

  private updateEnemy(world: World, enemyId: EntityId, nowMs: number, playerId: EntityId): void {
    const ai = world.get<EnemyAi>(enemyId, 'enemyAi')!;
    const transform = world.get<Transform>(enemyId, 'transform')!;
    const mover = world.get<Mover>(enemyId, 'mover')!;
    const def = ai.defId ? this.deps.enemyDefs.get(ai.defId) : undefined;
    const player = this.playerContext(world, playerId);

    const health = world.get<Health>(enemyId, 'health');
    if (ai.state !== 'dead' && health && health.hp <= 0) {
      ai.state = 'dead';
      ai.targetId = undefined;
    }
    if (ai.state === 'dead' || !def) {
      mover.velocityX = 0;
      mover.velocityY = 0;
      return;
    }

    if (ai.state === 'stagger') {
      if (nowMs < ai.stateEndsAtMs) {
        this.applyKnockback(world, enemyId, mover, nowMs);
        return;
      }
      ai.state = player && ai.targetId === playerId ? 'chase' : 'idle';
      if (ai.state === 'idle') ai.stateEndsAtMs = nowMs + IDLE_PAUSE_MS;
    }

    if (this.applyKnockback(world, enemyId, mover, nowMs)) return;

    const distToPlayer = player
      ? Math.hypot(player.center.x - centerOf(transform).x, player.center.y - centerOf(transform).y)
      : Infinity;

    switch (ai.state) {
      case 'idle': {
        if (player && distToPlayer <= def.aggroRadius) {
          ai.state = 'chase';
          ai.targetId = playerId;
          this.handleChase(world, ai, def, enemyId, nowMs, player, distToPlayer);
        } else if (ai.stateEndsAtMs === 0) {
          ai.stateEndsAtMs = nowMs + IDLE_PAUSE_MS;
          mover.velocityX = 0;
          mover.velocityY = 0;
        } else if (nowMs >= ai.stateEndsAtMs) {
          ai.state = 'patrol';
          ai.stateEndsAtMs = 0;
          this.handlePatrol(world, ai, def, enemyId, nowMs, playerId, player, distToPlayer);
        } else {
          mover.velocityX = 0;
          mover.velocityY = 0;
        }
        break;
      }
      case 'patrol': {
        this.handlePatrol(world, ai, def, enemyId, nowMs, playerId, player, distToPlayer);
        break;
      }
      case 'chase': {
        if (!player || distToPlayer > def.aggroRadius * DEAGGRO_FACTOR) {
          ai.state = 'idle';
          ai.targetId = undefined;
          ai.stateEndsAtMs = nowMs + IDLE_PAUSE_MS;
          mover.velocityX = 0;
          mover.velocityY = 0;
        } else {
          this.handleChase(world, ai, def, enemyId, nowMs, player, distToPlayer);
        }
        break;
      }
      case 'windup': {
        mover.velocityX = 0;
        mover.velocityY = 0;
        if (nowMs >= ai.stateEndsAtMs) {
          const attackDef = this.attackDefFor(def);
          ai.state = 'attack';
          ai.stateEndsAtMs = nowMs + (attackDef?.activeMs ?? 0);
        }
        break;
      }
      case 'attack': {
        mover.velocityX = 0;
        mover.velocityY = 0;
        if (nowMs >= ai.stateEndsAtMs) {
          const attackDef = this.attackDefFor(def);
          ai.state = 'recover';
          ai.stateEndsAtMs = nowMs + (attackDef?.recoveryMs ?? 0);
        }
        break;
      }
      case 'recover': {
        mover.velocityX = 0;
        mover.velocityY = 0;
        if (nowMs >= ai.stateEndsAtMs) ai.state = 'chase';
        break;
      }
    }
  }

  private handlePatrol(
    world: World,
    ai: EnemyAi,
    def: EnemyDef,
    enemyId: EntityId,
    nowMs: number,
    playerId: EntityId,
    player: { center: { x: number; y: number }; transform: Transform } | undefined,
    distToPlayer: number,
  ): void {
    const transform = world.get<Transform>(enemyId, 'transform')!;
    const mover = world.get<Mover>(enemyId, 'mover')!;
    if (player && distToPlayer <= def.aggroRadius) {
      ai.state = 'chase';
      ai.targetId = playerId;
      this.handleChase(world, ai, def, enemyId, nowMs, player, distToPlayer);
      return;
    }
    const offset = PATROL_OFFSETS[ai.patrolPointIndex % PATROL_OFFSETS.length]!;
    const target = { x: ai.homeX + offset.x, y: ai.homeY + offset.y };
    if (Math.hypot(target.x - transform.x, target.y - transform.y) <= 4) {
      ai.patrolPointIndex = (ai.patrolPointIndex + 1) % PATROL_OFFSETS.length;
      ai.state = 'idle';
      ai.stateEndsAtMs = nowMs + IDLE_PAUSE_MS;
      mover.velocityX = 0;
      mover.velocityY = 0;
    } else {
      this.steer(world, enemyId, target.x, target.y, nowMs);
    }
  }

  private handleChase(
    world: World,
    ai: EnemyAi,
    def: EnemyDef,
    enemyId: EntityId,
    nowMs: number,
    player: { center: { x: number; y: number }; transform: Transform },
    distToPlayer: number,
  ): void {
    const transform = world.get<Transform>(enemyId, 'transform')!;
    const mover = world.get<Mover>(enemyId, 'mover')!;
    if (distToPlayer <= def.attackRange) {
      this.faceToward(transform, player.center);
      const attackDef = this.attackDefFor(def);
      const attack = attackDef
        ? this.deps.combat.startAttack(world, enemyId, attackDef, nowMs)
        : null;
      mover.velocityX = 0;
      mover.velocityY = 0;
      if (attack && attackDef) {
        ai.state = 'windup';
        ai.stateEndsAtMs = nowMs + attackDef.windupMs;
      } else {
        ai.state = 'recover';
        ai.stateEndsAtMs = nowMs + (attackDef?.recoveryMs ?? 300);
      }
      return;
    }
    this.steer(world, enemyId, player.transform.x, player.transform.y, nowMs);
  }

  private attackDefFor(def: EnemyDef): AttackDef | undefined {
    const firstAttackId = def.attacks[0];
    return firstAttackId ? this.deps.attackDefs.get(firstAttackId) : undefined;
  }

  private steer(
    world: World,
    enemyId: EntityId,
    targetX: number,
    targetY: number,
    nowMs: number,
  ): void {
    const transform = world.get<Transform>(enemyId, 'transform')!;
    const mover = world.get<Mover>(enemyId, 'mover')!;
    const dx = targetX - transform.x;
    const dy = targetY - transform.y;
    const length = Math.hypot(dx, dy);
    const speed =
      mover.speed * (this.deps.statuses?.speedMultiplierFor(world, enemyId, nowMs) ?? 1);
    if (length <= 0) {
      mover.velocityX = 0;
      mover.velocityY = 0;
      return;
    }
    mover.velocityX = (dx / length) * speed;
    mover.velocityY = (dy / length) * speed;
    this.faceToward(transform, { x: targetX + 8, y: targetY + 12 });
  }

  private faceToward(transform: Transform, point: { x: number; y: number }): void {
    const center = centerOf(transform);
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    if (dx === 0 && dy === 0) return;
    if (Math.abs(dx) > Math.abs(dy)) transform.facing = dx < 0 ? 'left' : 'right';
    else transform.facing = dy < 0 ? 'up' : 'down';
  }

  private applyKnockback(world: World, enemyId: EntityId, mover: Mover, nowMs: number): boolean {
    const knockback = world.get<Knockback>(enemyId, 'knockback');
    if (!knockback || nowMs >= knockback.endsAtMs) return false;
    const factor = Math.max(0, Math.min(1, (knockback.endsAtMs - nowMs) / KNOCKBACK_DURATION_MS));
    mover.velocityX = knockback.velocityX * factor;
    mover.velocityY = knockback.velocityY * factor;
    return true;
  }

  private playerContext(
    world: World,
    playerId: EntityId,
  ): { center: { x: number; y: number }; transform: Transform } | undefined {
    const transform = world.get<Transform>(playerId, 'transform');
    if (!transform) return undefined;
    const health = world.get<Health>(playerId, 'health');
    if (health && health.hp <= 0) return undefined;
    const control = world.get<PlayerControl>(playerId, 'playerControl');
    if (control?.mode === 'dead') return undefined;
    return { center: centerOf(transform), transform };
  }
}
