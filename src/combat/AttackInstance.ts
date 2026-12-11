import type { AttackDef } from '../content/schema';
import type { EntityId } from '../ecs/Entity';
import type { Facing } from '../ecs/components/Transform';
import type { Rect } from '../utils/Rect';

export type AttackPhase = 'windup' | 'active' | 'recovery' | 'cancelled';
export type AttackerTeam = 'player' | 'demon' | 'human';

export interface AttackInstance {
  readonly id: number;
  readonly ownerId: EntityId;
  readonly ownerTeam: AttackerTeam;
  readonly def: AttackDef;
  /** Current phase; cancelled is sticky, other phases follow the timing windows. */
  phase: AttackPhase;
  readonly startedAtMs: number;
  readonly hitAtMs: number;
  /** World-space hitbox locked at creation (windup start); never follows the owner. */
  readonly hitbox: Rect;
  readonly alreadyHit: Set<EntityId>;
}

export interface CreateAttackInstanceInput {
  ownerId: EntityId;
  ownerTeam: AttackerTeam;
  def: AttackDef;
  facing: Facing;
  ownerRect: Rect;
  startedAtMs: number;
}

let nextAttackId = 1;

function validateDef(def: AttackDef): void {
  for (const key of ['windupMs', 'activeMs', 'recoveryMs'] as const) {
    if (!Number.isFinite(def[key]) || def[key] < 0) {
      throw new RangeError(`Attack "${def.id}" ${key} must be finite and non-negative.`);
    }
  }
  const { w, h, reach } = def.hitbox;
  if (
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    !Number.isFinite(reach) ||
    w <= 0 ||
    h <= 0 ||
    reach < 0
  ) {
    throw new RangeError(`Attack "${def.id}" hitbox dimensions must be finite and positive.`);
  }
}

/**
 * Locked hitbox geometry: the hitbox centre sits `reach` px beyond the
 * owner's edge in the facing direction (so `reach ≈ w/2` starts the hitbox
 * right at the owner, matching the content data where reach is roughly half
 * the along-axis extent); `w` is the extent along the facing axis and `h`
 * the perpendicular extent, centred on the owner.
 */
export function lockHitbox(def: AttackDef, facing: Facing, owner: Rect): Rect {
  const { w, h, reach } = def.hitbox;
  const centerX = owner.x + owner.width / 2;
  const centerY = owner.y + owner.height / 2;
  switch (facing) {
    case 'right':
      return { x: owner.x + owner.width + reach - w / 2, y: centerY - h / 2, width: w, height: h };
    case 'left':
      return { x: owner.x - reach - w / 2, y: centerY - h / 2, width: w, height: h };
    case 'down':
      return { x: centerX - h / 2, y: owner.y + owner.height + reach - w / 2, width: h, height: w };
    case 'up':
      return { x: centerX - h / 2, y: owner.y - reach - w / 2, width: h, height: w };
  }
}

export function createAttackInstance(input: CreateAttackInstanceInput): AttackInstance {
  validateDef(input.def);
  const { ownerRect, startedAtMs } = input;
  if (
    !Number.isFinite(ownerRect.x) ||
    !Number.isFinite(ownerRect.y) ||
    !Number.isFinite(ownerRect.width) ||
    !Number.isFinite(ownerRect.height) ||
    ownerRect.width <= 0 ||
    ownerRect.height <= 0
  ) {
    throw new RangeError('Attack owner rect must be finite with positive dimensions.');
  }
  if (!Number.isFinite(startedAtMs) || startedAtMs < 0) {
    throw new RangeError('Attack startedAtMs must be finite and non-negative.');
  }
  return {
    id: nextAttackId++,
    ownerId: input.ownerId,
    ownerTeam: input.ownerTeam,
    def: input.def,
    phase: 'windup',
    startedAtMs,
    hitAtMs: startedAtMs + input.def.windupMs,
    hitbox: lockHitbox(input.def, input.facing, ownerRect),
    alreadyHit: new Set(),
  };
}

export function getAttackPhase(attack: AttackInstance, nowMs: number): AttackPhase {
  if (attack.phase === 'cancelled') return 'cancelled';
  if (!Number.isFinite(nowMs) || nowMs < attack.hitAtMs) return 'windup';
  const elapsed = nowMs - attack.startedAtMs;
  if (elapsed < attack.def.windupMs + attack.def.activeMs) return 'active';
  return 'recovery';
}

export function isAttackFinished(attack: AttackInstance, nowMs: number): boolean {
  if (attack.phase === 'cancelled') return true;
  if (!Number.isFinite(nowMs)) return false;
  const totalMs = attack.def.windupMs + attack.def.activeMs + attack.def.recoveryMs;
  return nowMs - attack.startedAtMs >= totalMs;
}

export function cancelAttack(attack: AttackInstance): void {
  attack.phase = 'cancelled';
}
