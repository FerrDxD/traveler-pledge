// Geometri serangan musuh: kotak di depan, lingkaran di sekitar pemilik, atau area di posisi target.
import type { AttackDef } from '@/content/schema';
import type { Rect } from '@/utils/math';
import { computeHitbox } from './AttackInstance';
import type { EnemyAIState } from './CombatActions';

/** Jeda tambahan setelah recovery sebelum musuh boleh menyerang lagi. */
export const ENEMY_ATTACK_GAP_MS = 250;

export type EnemyTelegraphStyle = NonNullable<AttackDef['telegraphStyle']>;
export type EnemyTelegraphPattern = 'box' | 'chevron' | 'impact' | 'lane' | 'ring' | 'reticle';

export interface EnemyTelegraphSpec {
  readonly color: number;
  readonly pattern: EnemyTelegraphPattern;
  readonly label: string;
}

/** Satu gaya visual unik per serangan bos; pola bentuk dan warna berbeda agar tidak hanya bergantung pada warna. */
export const ENEMY_TELEGRAPH_SPECS: Readonly<Record<EnemyTelegraphStyle, EnemyTelegraphSpec>> = {
  basic: { color: 0xff5a3a, pattern: 'box', label: 'Serangan' },
  sweep: { color: 0xffb347, pattern: 'chevron', label: 'Tebasan' },
  slam: { color: 0xff4d6d, pattern: 'impact', label: 'Hantaman' },
  lunge: { color: 0x4dd8ff, pattern: 'lane', label: 'Terjangan' },
  nova: { color: 0xc77dff, pattern: 'ring', label: 'Gelombang' },
  eruption: { color: 0xffe14d, pattern: 'reticle', label: 'Letusan' },
};

export function enemyTelegraphSpec(def: Pick<AttackDef, 'telegraphStyle'>): EnemyTelegraphSpec {
  return ENEMY_TELEGRAPH_SPECS[def.telegraphStyle ?? 'basic'];
}

/** Total jendela aman setelah serangan aktif: recovery ditambah jeda cooldown musuh. */
export function enemySafeWindowMs(def: Pick<AttackDef, 'recoveryMs'>): number {
  return def.recoveryMs + ENEMY_ATTACK_GAP_MS;
}

export interface EnemySafeWindowState {
  state: EnemyAIState;
  attackRecoverUntilMs: number;
  attackCooldownUntilMs: number;
}

/** Musuh sedang recovery atau masih dalam jeda cooldown setelah serangan: pemain punya jendela aman. */
export function isEnemySafeWindow(e: EnemySafeWindowState, now: number): boolean {
  if (e.state === 'recover') return now < e.attackRecoverUntilMs;
  if (e.state !== 'chase') return false;
  return e.attackRecoverUntilMs > 0 && now >= e.attackRecoverUntilMs && now < e.attackCooldownUntilMs;
}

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
