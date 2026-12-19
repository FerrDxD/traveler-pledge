// Aturan fase boss: enrage di bawah ambang HP, urutan serangan, dan gerbang arena.
import type { EnemyDef } from '@/content/schema';

export type EnrageRule = NonNullable<EnemyDef['enrage']>;

/** Boss enraged bila HP tersisa di bawah `threshold` fraksi HP maksimum (mis. 0,3 = 30%). */
export function isEnragedHp(hp: number, maxHp: number, threshold: number): boolean {
  if (maxHp <= 0 || hp <= 0) return false;
  return hp / maxHp < threshold;
}

export interface ScaledAttackTiming {
  windupMs: number;
  activeMs: number;
  recoveryMs: number;
  gapMs: number;
}

/** Skala waktu serangan musuh; `speedMult` 3 berarti windup/active/recovery 3x lebih cepat. */
export function scaledAttackTiming(
  def: { windupMs: number; activeMs: number; recoveryMs: number },
  speedMult: number,
  gapMs: number,
): ScaledAttackTiming {
  const mult = Math.max(1, speedMult);
  return {
    windupMs: Math.max(1, Math.round(def.windupMs / mult)),
    activeMs: Math.max(1, Math.round(def.activeMs / mult)),
    recoveryMs: Math.max(0, Math.round(def.recoveryMs / mult)),
    gapMs: Math.max(0, Math.round(gapMs)),
  };
}

/** Urutan indeks acak tanpa pengulangan (Fisher-Yates) memakai rng.next(). */
export function shuffleAttackOrder(count: number, rng: { next(): number }): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const tmp = order[i]!;
    order[i] = order[j]!;
    order[j] = tmp;
  }
  return order;
}

export interface AttackSequenceState {
  step: number;
  bag: number[];
}

export function createAttackSequence(): AttackSequenceState {
  return { step: 0, bag: [] };
}

/** Indeks serangan berikutnya: linear (0..n-1 berulang) atau acak per siklus saat enraged. */
export function nextAttackIndex(
  count: number,
  enraged: boolean,
  state: AttackSequenceState,
  rng: { next(): number },
): number {
  if (count <= 0) return 0;
  if (enraged) {
    if (state.bag.length === 0) state.bag = shuffleAttackOrder(count, rng);
    return state.bag.shift()!;
  }
  const idx = state.step % count;
  state.step = (idx + 1) % count;
  return idx;
}

/** Indeks serangan berikutnya tanpa memajukan urutan (untuk cek jangkauan pemicu). */
export function peekAttackIndex(
  count: number,
  enraged: boolean,
  state: AttackSequenceState,
  rng: { next(): number },
): number {
  if (count <= 0) return 0;
  if (!enraged) return state.step % count;
  if (state.bag.length === 0) state.bag = shuffleAttackOrder(count, rng);
  return state.bag[0]!;
}

export interface BossGateInput {
  bossAlive: boolean;
  bossActive: boolean;
  playerY: number;
  gateTopY: number;
}

/** Gerbang arena ditutup saat bos aktif dan pemain sudah berada di dalam ruang bos. */
export function shouldCloseBossGate(input: BossGateInput): boolean {
  return input.bossAlive && input.bossActive && input.playerY <= input.gateTopY;
}

export interface BossDormantInput {
  gateOpen: boolean;
  playerY: number;
  gateTopY: number;
}

/** Boss diam di tengah arena sampai gerbang dibuka dan pemain sudah masuk ke dalam. */
export function isBossDormant(input: BossDormantInput): boolean {
  return !input.gateOpen || input.playerY > input.gateTopY;
}
