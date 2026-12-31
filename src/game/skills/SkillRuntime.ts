// SkillRuntime: state sementara dan rencana aktivasi skill (domain murni, tanpa Pixi).
import type { SkillDef } from '@/content/schema';
import {
  levelForCount,
  meatConsumption,
  type SkillActivationContext,
  type SkillPlan,
  type PlanResult,
  type CanActivateResult,
  type IronBurstResult,
  getLevelConfig,
} from './skillRules';

export class SkillRuntime {
  /** Definisi skill untuk lookup parameter. */
  private readonly defs: readonly SkillDef[];

  /** Cooldown per skill id (simMs saat cooldown berakhir). */
  cooldownUntil: Record<string, number> = {};

  /** Iron Stand aktif: { until: simMs, stored: damage tersimpan, level: 1|2|3 }. */
  ironStand: { until: number; stored: number; level: 1 | 2 | 3 } | null = null;

  /** Shadow Step buff: sampai kapan, multiplier berapa. */
  shadowBuffUntil = 0;
  shadowBuffMul = 1;

  /** Echo Slash perfect window: sampai kapan. */
  echoWindowUntil = 0;

  /** War Cry ATK buff: sampai kapan, multiplier berapa. */
  atkBuffUntil = 0;
  atkBuffMul = 1;

  /** ID skill yang baru saja diaktifkan (untuk efek visual HUD). */
  justActivated: string | null = null;
  private justActivatedUntil = 0;

  constructor(defs: readonly SkillDef[]) {
    this.defs = defs;
  }

  private findDef(skillId: string): SkillDef | undefined {
    return this.defs.find((d) => d.id === skillId);
  }

  /** Cek apakah skill bisa diaktifkan sekarang. */
  canActivate(
    progression: { levelOf: (id: string) => 0 | 1 | 2 | 3; equipped: string | null; countOf: (id: string) => number },
    skillId: string,
    ctx: SkillActivationContext
  ): CanActivateResult {
    const level = progression.levelOf(skillId);
    if (level === 0) return { ok: false, reason: 'locked' };
    if (progression.equipped !== skillId) return { ok: false, reason: 'unequipped' };
    if (this.cooldownUntil[skillId] && this.cooldownUntil[skillId] > ctx.simNow) return { ok: false, reason: 'cooldown' };

    const def = this.findDef(skillId);
    if (!def) return { ok: false, reason: 'unknown' };
    const lvlConfig = getLevelConfig(def, level as 1 | 2 | 3);
    if (!lvlConfig) return { ok: false, reason: 'unknown' };
    if (ctx.stamina < lvlConfig.staminaCost) return { ok: false, reason: 'stamina' };

    // Iron Stand Lv3 boleh saat lumpuh
    if (def.active.kind === 'iron_stand' && level === 3 && ctx.isParalyzed) {
      return { ok: true };
    }
    if (ctx.isParalyzed) return { ok: false, reason: 'paralyzed' };

    return { ok: true };
  }

  /** Rencanakan aktivasi: hitung angka sesuai level def. */
  plan(
    progression: { levelOf: (id: string) => 0 | 1 | 2 | 3; equipped: string | null; countOf: (id: string) => number },
    skillId: string,
    ctx: SkillActivationContext
  ): PlanResult | { ok: false; reason: 'locked' | 'unequipped' | 'cooldown' | 'stamina' | 'paralyzed' | 'unknown' } {
    const can = this.canActivate(progression, skillId, ctx);
    if (!can.ok) return can;

    const level = progression.levelOf(skillId);
    const def = this.findDef(skillId);
    if (!def) return { ok: false, reason: 'unknown' };
    const lvlConfig = getLevelConfig(def, level as 1 | 2 | 3);
    if (!lvlConfig) return { ok: false, reason: 'unknown' };

    const kind = def.active.kind;

    let plan: SkillPlan;

    switch (kind) {
      case 'acid_spray': {
        const c = lvlConfig as { damageMul: number; rangePx: number; halfAngleDeg: number; poisonDps: number; poisonDurationMs: number; puddleDurationMs?: number; staminaCost: number; cooldownMs: number };
        plan = {
          kind: 'acid_spray',
          damageMul: c.damageMul,
          rangePx: c.rangePx,
          halfAngleDeg: c.halfAngleDeg,
          poisonDps: c.poisonDps,
          poisonDurationMs: c.poisonDurationMs,
          puddleDurationMs: c.puddleDurationMs,
        };
        break;
      }
      case 'iron_stand': {
        const c = lvlConfig as { holdMs: number; damageTakenMul: number; burstBase: number; storedDamageMul: number; radiusPx: number; staggerMs: number; knockbackPx: number; healStoredMul?: number; staminaCost: number; cooldownMs: number };
        plan = {
          kind: 'iron_stand',
          holdMs: c.holdMs,
          damageTakenMul: c.damageTakenMul,
          burstBase: c.burstBase,
          storedDamageMul: c.storedDamageMul,
          radiusPx: c.radiusPx,
          staggerMs: c.staggerMs,
          knockbackPx: c.knockbackPx,
          healStoredMul: c.healStoredMul,
        };
        break;
      }
      case 'echo_slash': {
        const c = lvlConfig as { damageMul: number; rangePx: number; widthPx: number; staggerMs: number; perfectWindowMs: number; perfectDamageMul: number; perfectWidthPx: number; perfectStaminaCost?: number; staminaCost: number; cooldownMs: number };
        const perfectWindow = c.perfectWindowMs ?? 2500;
        const isPerfect = ctx.lastParryAt !== null && ctx.now - ctx.lastParryAt <= perfectWindow;
        plan = {
          kind: 'echo_slash',
          damageMul: isPerfect ? c.damageMul * c.perfectDamageMul : c.damageMul,
          rangePx: c.rangePx,
          widthPx: isPerfect ? c.perfectWidthPx : c.widthPx,
          staggerMs: c.staggerMs,
          perfectWindowMs: c.perfectWindowMs,
          perfectDamageMul: c.perfectDamageMul,
          perfectWidthPx: c.perfectWidthPx,
          perfectStaminaCost: isPerfect && c.perfectStaminaCost !== undefined ? c.perfectStaminaCost : undefined,
        };
        if (isPerfect) this.echoWindowUntil = ctx.simNow + perfectWindow;
        break;
      }
      case 'shadow_step': {
        const c = lvlConfig as { distancePx: number; iframesMs: number; nextDamageMul: number; buffDurationMs: number; afterimageBlastPx?: number; afterimageBlastMs?: number; perfectWindowMs?: number; perfectCooldownMs?: number; staminaCost: number; cooldownMs: number };
        plan = {
          kind: 'shadow_step',
          distancePx: c.distancePx,
          iframesMs: c.iframesMs,
          nextDamageMul: c.nextDamageMul,
          buffDurationMs: c.buffDurationMs,
          afterimageBlastPx: c.afterimageBlastPx,
          afterimageBlastMs: c.afterimageBlastMs,
          perfectWindowMs: c.perfectWindowMs,
          perfectCooldownMs: c.perfectCooldownMs,
        };
        // Set shadow buff untuk serangan berikutnya
        this.shadowBuffUntil = ctx.simNow + c.buffDurationMs;
        this.shadowBuffMul = c.nextDamageMul;
        break;
      }
      case 'war_cry': {
        const c = lvlConfig as { radiusPx: number; staggerMs: number; atkBuffMul: number; buffDurationMs: number; vulnMul?: number; vulnDurationMs?: number; staminaCost: number; cooldownMs: number };
        plan = {
          kind: 'war_cry',
          radiusPx: c.radiusPx,
          staggerMs: c.staggerMs,
          atkBuffMul: c.atkBuffMul,
          buffDurationMs: c.buffDurationMs,
          vulnMul: c.vulnMul,
          vulnDurationMs: c.vulnDurationMs,
        };
        // Set war cry ATK buff
        this.atkBuffUntil = ctx.simNow + c.buffDurationMs;
        this.atkBuffMul = c.atkBuffMul;
        break;
      }
      default:
        return { ok: false, reason: 'unknown' };
    }

    return { ok: true, plan, staminaCost: lvlConfig.staminaCost, cooldownMs: lvlConfig.cooldownMs };
  }

  /** Tandai skill sudah diaktifkan: set cooldown + init ironStand jika perlu. */
  confirmActivated(skillId: string, simNow: number, cooldownMs: number, level: 1 | 2 | 3 = 1): void {
    this.cooldownUntil[skillId] = simNow + cooldownMs;
    this.justActivated = skillId;
    this.justActivatedUntil = simNow + 500; // tampilkan 500ms
    const def = this.findDef(skillId);
    if (def?.active.kind === 'iron_stand') {
      const lvlConfig = getLevelConfig(def, level);
      const c = lvlConfig as { holdMs: number } | undefined;
      this.ironStand = {
        until: simNow + (c?.holdMs ?? 1000),
        stored: 0,
        level,
      };
    }
  }

  /** Akumulasi damage masuk selama Iron Stand aktif. */
  recordIncoming(amount: number): void {
    if (this.ironStand && this.ironStand.until > 0) {
      this.ironStand.stored += amount;
    }
  }

  /** Konsumsi shadow buff: return multiplier lalu hanguskan. */
  consumeShadowBuff(simNow: number): number {
    if (this.shadowBuffUntil > simNow && this.shadowBuffMul > 1) {
      const mul = this.shadowBuffMul;
      this.shadowBuffMul = 1;
      this.shadowBuffUntil = 0;
      return mul;
    }
    return 1;
  }

  /** Gabungkan multiplier shadow + war cry. */
  attackMultiplier(simNow: number): number {
    let mul = 1;
    if (this.shadowBuffUntil > simNow) mul *= this.shadowBuffMul;
    if (this.atkBuffUntil > simNow) mul *= this.atkBuffMul;
    return mul;
  }

  /** Tick per frame: cek Iron Stand window habis → produce burst. */
  tick(simNow: number): { ironBurst?: IronBurstResult } {
    // Clear justActivated after timeout
    if (this.justActivated && this.justActivatedUntil <= simNow) {
      this.justActivated = null;
      this.justActivatedUntil = 0;
    }
    if (this.ironStand && this.ironStand.until > 0 && this.ironStand.until <= simNow) {
      const stored = this.ironStand.stored;
      const level = this.ironStand.level;
      const burstBase = this.getIronStandBaseBurst(level);
      const storedMul = this.getIronStandStoredMul(level);
      const radius = this.getIronStandRadius(level);
      const stagger = this.getIronStandStagger(level);
      const knockback = this.getIronStandKnockback(level);
      const healMul = this.getIronStandHealMul(level);

      const damage = burstBase + stored * storedMul;
      const heal = healMul ? Math.round(stored * healMul) : undefined;

      this.ironStand = null;

      return {
        ironBurst: {
          stored,
          damage,
          radiusPx: radius,
          staggerMs: stagger,
          knockbackPx: knockback,
          heal,
        },
      };
    }
    return {};
  }

  /** Reset semua state (saat load game baru). */
  clear(): void {
    this.cooldownUntil = {};
    this.ironStand = null;
    this.shadowBuffUntil = 0;
    this.shadowBuffMul = 1;
    this.echoWindowUntil = 0;
    this.atkBuffUntil = 0;
    this.atkBuffMul = 1;
  }

  // ---- Private helpers ----

  private getIronStandBaseBurst(level: 1 | 2 | 3): number {
    return level === 3 ? 16 : level === 2 ? 12 : 8;
  }
  private getIronStandStoredMul(level: 1 | 2 | 3): number {
    return level === 3 ? 1.4 : level === 2 ? 1.2 : 1.0;
  }
  private getIronStandRadius(level: 1 | 2 | 3): number {
    return 56;
  }
  private getIronStandStagger(level: 1 | 2 | 3): number {
    return 500;
  }
  private getIronStandKnockback(level: 1 | 2 | 3): number {
    return 24;
  }
  private getIronStandHealMul(level: 1 | 2 | 3): number | undefined {
    return level === 3 ? 0.25 : undefined;
  }
}