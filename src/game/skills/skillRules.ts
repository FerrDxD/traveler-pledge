// Aturan murni skill: angka, level, pasif — tanpa Pixi, tanpa side effect.
import type { SkillDef } from '@/content/schema';

export function levelForCount(def: SkillDef, count: number): 0 | 1 | 2 | 3 {
  const t = def.thresholds;
  if (count >= (t[2] ?? Infinity)) return 3;
  if (count >= (t[1] ?? Infinity)) return 2;
  if (count >= (t[0] ?? Infinity)) return 1;
  return 0;
}

export interface MeatConsumptionResult {
  statusId: string | null;
  durationMul: number;
  heal: number;
}

/** Aturan pasif Perut Iblis (skill_acid_gut) saat memakan daging mentah. */
export function meatConsumption(level: 0 | 1 | 2 | 3): MeatConsumptionResult {
  switch (level) {
    case 0:
      return { statusId: 'poison', durationMul: 1, heal: 0 };
    case 1:
      return { statusId: 'poison', durationMul: 0.5, heal: 0 };
    case 2:
      return { statusId: null, durationMul: 1, heal: 0 };
    case 3:
      return { statusId: null, durationMul: 1, heal: 8 };
    default:
      return { statusId: 'poison', durationMul: 1, heal: 0 };
  }
}

/** Helper ambil level config dari def. */
export function getLevelConfig(def: SkillDef, level: 1 | 2 | 3) {
  return def.levels[level - 1];
}

export type SkillFacing = 'up' | 'down' | 'left' | 'right';

export interface SkillActivationContext {
  now: number;
  simNow: number;
  stamina: number;
  playerAtk: number;
  facing: SkillFacing;
  dirX: number;
  dirY: number;
  lastParryAt: number | null;
  lastPerfectDodgeAt: number | null;
  isParalyzed: boolean;
}

// ===== Plan types per kind =====

export type AcidSprayPlan = {
  kind: 'acid_spray';
  damageMul: number;
  rangePx: number;
  halfAngleDeg: number;
  poisonDps: number;
  poisonDurationMs: number;
  puddleDurationMs?: number;
};

export type IronStandPlan = {
  kind: 'iron_stand';
  holdMs: number;
  damageTakenMul: number;
  burstBase: number;
  storedDamageMul: number;
  radiusPx: number;
  staggerMs: number;
  knockbackPx: number;
  healStoredMul?: number;
};

export type EchoSlashPlan = {
  kind: 'echo_slash';
  damageMul: number;
  rangePx: number;
  widthPx: number;
  staggerMs: number;
  perfectWindowMs: number;
  perfectDamageMul: number;
  perfectWidthPx: number;
  isPerfect: boolean;
};

export type ShadowStepPlan = {
  kind: 'shadow_step';
  distancePx: number;
  iframesMs: number;
  nextDamageMul: number;
  buffDurationMs: number;
  afterimageBlastPx?: number;
  afterimageBlastMs?: number;
  perfectWindowMs?: number;
  perfectCooldownMs?: number;
  perfectReset: boolean;
};

export type WarCryPlan = {
  kind: 'war_cry';
  radiusPx: number;
  staggerMs: number;
  atkBuffMul: number;
  buffDurationMs: number;
  vulnMul?: number;
  vulnDurationMs?: number;
};

export type SkillPlan =
  | AcidSprayPlan
  | IronStandPlan
  | EchoSlashPlan
  | ShadowStepPlan
  | WarCryPlan;

export interface PlanResult {
  ok: true;
  plan: SkillPlan;
  staminaCost: number;
  cooldownMs: number;
  level: 1 | 2 | 3;
}

export interface PlanError {
  ok: false;
  reason: 'locked' | 'unequipped' | 'cooldown' | 'stamina' | 'paralyzed' | 'unknown';
}

export type CanActivateResult = { ok: true } | PlanError;

export interface IronBurstResult {
  skillId: string;
  stored: number;
  damage: number;
  radiusPx: number;
  staggerMs: number;
  knockbackPx: number;
  heal?: number;
}