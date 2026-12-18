// Geometri serangan musuh: kotak di depan, lingkaran di sekitar pemilik, atau area di posisi target.
import type { AttackDef } from '@/content/schema';
import type { Rect } from '@/utils/math';
import { computeHitbox } from './AttackInstance';

export type AttackShape = NonNullable<AttackDef['shape']>;

export function computeEnemyAttackHitbox(
  ownerX: number,
  ownerY: number,
  targetX: number,
  targetY: number,
  def: Pick<AttackDef, 'hitbox' | 'shape'>,
): Rect {
  const { w, h, reach } = def.hitbox;
  const shape: AttackShape = def.shape ?? 'forward';
  if (shape === 'ring') {
    return { x: Math.round(ownerX - w / 2), y: Math.round(ownerY - 8 - h / 2), w, h };
  }
  if (shape === 'targeted') {
    return { x: Math.round(targetX - w / 2), y: Math.round(targetY - 8 - h / 2), w, h };
  }
  const dx = targetX - ownerX;
  const dy = targetY - ownerY;
  const len = Math.hypot(dx, dy) || 1;
  return computeHitbox(ownerX, ownerY, dx / len, dy / len, w, h, reach);
}

export function attackTriggerRange(def: Pick<AttackDef, 'range'> | undefined, fallback: number): number {
  return def?.range ?? fallback;
}
