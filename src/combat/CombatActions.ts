// Aturan keputusan tempur murni (tanpa PixiJS): dash/dodge dan serang/parry.
import type { AttackInstance, EntityId } from './AttackInstance';
import { queryThreats, type Threat } from './ThreatEvaluator';
import type { CombatConfig } from '@/content/schema';
import type { Rect } from '@/utils/math';

export type EnemyAIState = 'idle' | 'patrol' | 'chase' | 'windup' | 'attack' | 'recover' | 'stagger' | 'dead';

export interface Engagement {
  targetIsPlayer: boolean;
  state: EnemyAIState;
}

const ENGAGED_STATES: ReadonlySet<EnemyAIState> = new Set(['chase', 'windup', 'attack', 'recover', 'stagger']);

/**
 * Musuh dianggap "sedang bertarung dengan Regara" bila menargetkan pemain dan berada di state
 * Chase/Windup/Attack/Recover/Stagger. Bukan satu peta penuh.
 */
export function isEngaged(e: Engagement): boolean {
  return e.targetIsPlayer && ENGAGED_STATES.has(e.state);
}

export interface DashInput {
  canAct: boolean;
  dashReadyAtMs: number;
  perfectDodgeReadyAtMs: number;
  stamina: number;
  hurtbox: Rect;
  attacks: Iterable<AttackInstance>;
  config: Pick<CombatConfig, 'dash' | 'perfectDodge'>;
  pressedAtMs: number;
}

export type DashDecision =
  | { kind: 'none'; threats: Threat[] }
  | { kind: 'dash'; threats: Threat[] }
  | { kind: 'perfectDodge'; threats: Threat[] };

/**
 * Keputusan tombol dash. Selama cooldown dodge sempurna, tombol tetap menghasilkan dash biasa
 * meski kondisi dodge sempurna terpenuhi.
 */
export function evaluateDash(ctx: DashInput): DashDecision {
  const t = ctx.pressedAtMs;
  if (!ctx.canAct || ctx.dashReadyAtMs > t || ctx.stamina < ctx.config.dash.staminaCost) {
    return { kind: 'none', threats: [] };
  }
  const threats = queryThreats(ctx.attacks, ctx.hurtbox, 'player', t, ctx.config.perfectDodge.windowMs);
  const perfect = threats.length > 0 && t >= ctx.perfectDodgeReadyAtMs;
  return { kind: perfect ? 'perfectDodge' : 'dash', threats };
}

export interface AttackPressInput {
  attacks: Iterable<AttackInstance>;
  hurtbox: Rect;
  pressedAtMs: number;
  windowMs: number;
}

/** Tombol serang: bila ada ancaman dalam jendela parry, jadilah parry (menggantikan serangan biasa). */
export function evaluateAttackPress(ctx: AttackPressInput): Threat[] {
  return queryThreats(ctx.attacks, ctx.hurtbox, 'player', ctx.pressedAtMs, ctx.windowMs);
}

export function engagedIds(ids: EntityId[], lookup: (id: EntityId) => Engagement | undefined): EntityId[] {
  const out: EntityId[] = [];
  for (const id of ids) {
    const e = lookup(id);
    if (e && isEngaged(e)) out.push(id);
  }
  return out;
}
