// SkillRuntime: state sementara dan rencana aktivasi skill (domain murni, tanpa Pixi).
import type { SkillDef } from '@/content/schema';
import {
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

  /** Iron Stand aktif: state window hold + parameter burst/cooldown. */
  ironStand:
    | {
        skillId: string;
        until: number;
        stored: number;
        level: 1 | 2 | 3;
        cooldownMs: number;
        burstBase: number;
        storedDamageMul: number;
        radiusPx: number;
        staggerMs: number;
        knockbackPx: number;
        healStoredMul?: number;
      }
    | null = null;

  /** Shadow Step buff: sampai kapan, multiplier berapa. */
  shadowBuffUntil = 0;
  shadowBuffMul = 1;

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
    ctx: SkillActivationContext,
  ): CanActivateResult {
    const level = progression.levelOf(skillId);
    if (level === 0) return { ok: false, reason: 'locked' };
    if (progression.equipped !== skillId) return { ok: false, reason: 'unequipped' };

    const def = this.findDef(skillId);
    if (!def) return { ok: false, reason: 'unknown' };
    const kind = def.active.kind;

    // Iron Stand: tidak boleh aktif ulang saat window masih berjalan.
    if (kind === 'iron_stand' && this.ironStand && this.ironStand.until > ctx.simNow) {
      return { ok: false, reason: 'cooldown' };
    }
    if ((this.cooldownUntil[skillId] ?? 0) > ctx.simNow) return { ok: false, reason: 'cooldown' };

    const lvlConfig = getLevelConfig(def, level as 1 | 2 | 3);
    if (!lvlConfig) return { ok: false, reason: 'unknown' };

    let requiredStamina = lvlConfig.staminaCost;
    if (kind === 'echo_slash') {
      const c = lvlConfig as { perfectWindowMs?: number; perfectStaminaCost?: number };
      const perfectWindow = c.perfectWindowMs ?? 2500;
      const isPerfect = ctx.lastParryAt !== null && ctx.now - ctx.lastParryAt <= perfectWindow;
      if (isPerfect && c.perfectStaminaCost !== undefined) requiredStamina = c.perfectStaminaCost;
    }
    if (ctx.stamina < requiredStamina) return { ok: false, reason: 'stamina' };

    // Iron Stand Lv3 boleh saat lumpuh
    if (kind === 'iron_stand' && level === 3 && ctx.isParalyzed) {
      return { ok: true };
    }
    if (ctx.isParalyzed) return { ok: false, reason: 'paralyzed' };

    return { ok: true };
  }

  /** Rencanakan aktivasi: hitung angka sesuai level def. Murni (tanpa mutasi state). */
  plan(
    progression: { levelOf: (id: string) => 0 | 1 | 2 | 3; equipped: string | null; countOf: (id: string) => number },
    skillId: string,
    ctx: SkillActivationContext,
  ): PlanResult | { ok: false; reason: 'locked' | 'unequipped' | 'cooldown' | 'stamina' | 'paralyzed' | 'unknown' } {
    const can = this.canActivate(progression, skillId, ctx);
    if (!can.ok) return can;

    const level = progression.levelOf(skillId) as 1 | 2 | 3;
    const def = this.findDef(skillId);
    if (!def) return { ok: false, reason: 'unknown' };
    const lvlConfig = getLevelConfig(def, level);
    if (!lvlConfig) return { ok: false, reason: 'unknown' };

    const kind = def.active.kind;
    let plan: SkillPlan;
    let staminaCost = lvlConfig.staminaCost;

    switch (kind) {
      case 'acid_spray': {
        const c = lvlConfig as {
          damageMul: number;
          rangePx: number;
          halfAngleDeg: number;
          poisonDps: number;
          poisonDurationMs: number;
          puddleDurationMs?: number;
          staminaCost: number;
          cooldownMs: number;
        };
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
        const c = lvlConfig as {
          holdMs: number;
          damageTakenMul: number;
          burstBase: number;
          storedDamageMul: number;
          radiusPx: number;
          staggerMs: number;
          knockbackPx: number;
          healStoredMul?: number;
          staminaCost: number;
          cooldownMs: number;
        };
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
        const c = lvlConfig as {
          damageMul: number;
          rangePx: number;
          widthPx: number;
          staggerMs: number;
          perfectWindowMs: number;
          perfectDamageMul: number;
          perfectWidthPx: number;
          perfectStaminaCost?: number;
          staminaCost: number;
          cooldownMs: number;
        };
        const perfectWindow = c.perfectWindowMs ?? 2500;
        const isPerfect = ctx.lastParryAt !== null && ctx.now - ctx.lastParryAt <= perfectWindow;
        if (isPerfect && c.perfectStaminaCost !== undefined) staminaCost = c.perfectStaminaCost;
        plan = {
          kind: 'echo_slash',
          damageMul: isPerfect ? c.damageMul * c.perfectDamageMul : c.damageMul,
          rangePx: c.rangePx,
          widthPx: isPerfect ? c.perfectWidthPx : c.widthPx,
          staggerMs: c.staggerMs,
          perfectWindowMs: c.perfectWindowMs,
          perfectDamageMul: c.perfectDamageMul,
          perfectWidthPx: c.perfectWidthPx,
          isPerfect,
        };
        break;
      }
      case 'shadow_step': {
        const c = lvlConfig as {
          distancePx: number;
          iframesMs: number;
          nextDamageMul: number;
          buffDurationMs: number;
          afterimageBlastPx?: number;
          afterimageBlastMs?: number;
          perfectWindowMs?: number;
          perfectCooldownMs?: number;
          staminaCost: number;
          cooldownMs: number;
        };
        const perfectReset =
          !!c.perfectWindowMs &&
          ctx.lastPerfectDodgeAt !== null &&
          ctx.now - ctx.lastPerfectDodgeAt <= c.perfectWindowMs;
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
          perfectReset,
        };
        break;
      }
      case 'war_cry': {
        const c = lvlConfig as {
          radiusPx: number;
          staggerMs: number;
          atkBuffMul: number;
          buffDurationMs: number;
          vulnMul?: number;
          vulnDurationMs?: number;
          staminaCost: number;
          cooldownMs: number;
        };
        plan = {
          kind: 'war_cry',
          radiusPx: c.radiusPx,
          staggerMs: c.staggerMs,
          atkBuffMul: c.atkBuffMul,
          buffDurationMs: c.buffDurationMs,
          vulnMul: c.vulnMul,
          vulnDurationMs: c.vulnDurationMs,
        };
        break;
      }
      default:
        return { ok: false, reason: 'unknown' };
    }

    return { ok: true, plan, staminaCost, cooldownMs: lvlConfig.cooldownMs, level };
  }

  /**
   * Konfirmasi aktivasi: pasang state/buff. Cooldown dipasang langsung untuk
   * semua skill kecuali Iron Stand (cooldown Iron Stand mulai saat window habis/burst).
   */
  confirmActivated(skillId: string, simNow: number, plan: SkillPlan, cooldownMs: number, level: 1 | 2 | 3 = 1): void {
    this.justActivated = skillId;
    this.justActivatedUntil = simNow + 500; // tampilkan 500ms

    const def = this.findDef(skillId);
    const kind = def?.active.kind ?? plan.kind;

    if (kind === 'iron_stand' && plan.kind === 'iron_stand') {
      this.ironStand = {
        skillId,
        until: simNow + plan.holdMs,
        stored: 0,
        level,
        cooldownMs,
        burstBase: plan.burstBase,
        storedDamageMul: plan.storedDamageMul,
        radiusPx: plan.radiusPx,
        staggerMs: plan.staggerMs,
        knockbackPx: plan.knockbackPx,
        healStoredMul: plan.healStoredMul,
      };
      return; // cooldown dimulai saat burst (tick)
    }

    // Perfect Shadow Step (Lv3): reset cooldown langsung.
    if (kind === 'shadow_step' && plan.kind === 'shadow_step' && plan.perfectReset && plan.perfectCooldownMs) {
      this.cooldownUntil[skillId] = simNow + plan.perfectCooldownMs;
    } else {
      this.cooldownUntil[skillId] = simNow + cooldownMs;
    }

    if (plan.kind === 'shadow_step') {
      this.shadowBuffUntil = simNow + plan.buffDurationMs;
      this.shadowBuffMul = plan.nextDamageMul;
    } else if (plan.kind === 'war_cry') {
      this.atkBuffUntil = simNow + plan.buffDurationMs;
      this.atkBuffMul = plan.atkBuffMul;
    }
  }

  /** Akumulasi damage masuk (yang sudah dimitigasi) selama Iron Stand aktif. */
  recordIncoming(amount: number, simNow: number): void {
    if (!this.ironStand) return;
    if (this.ironStand.until <= simNow) {
      this.ironStand = null;
      return;
    }
    if (amount <= 0) return;
    this.ironStand.stored += amount;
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

  /** Gabungkan multiplier shadow + war cry (tanpa mengonsumsi shadow). */
  attackMultiplier(simNow: number): number {
    let mul = 1;
    if (this.shadowBuffUntil > simNow) mul *= this.shadowBuffMul;
    if (this.atkBuffUntil > simNow) mul *= this.atkBuffMul;
    return mul;
  }

  /** Multiplier pengurangan damage saat Iron Stand aktif. */
  ironStandDamageTakenMul(simNow: number): number {
    if (!this.ironStand || this.ironStand.until <= simNow) return 1;
    const def = this.findDef(this.ironStand.skillId);
    const lvl = def ? (getLevelConfig(def, this.ironStand.level) as { damageTakenMul?: number } | undefined) : undefined;
    return lvl?.damageTakenMul ?? 1;
  }

  ironStandActive(simNow: number): boolean {
    return !!this.ironStand && this.ironStand.until > simNow;
  }

  /** Tick per frame: cek Iron Stand window habis → produce burst + mulai cooldown. */
  tick(simNow: number): { ironBurst?: IronBurstResult } {
    // Clear justActivated after timeout
    if (this.justActivated && this.justActivatedUntil <= simNow) {
      this.justActivated = null;
      this.justActivatedUntil = 0;
    }
    if (this.ironStand && this.ironStand.until > 0 && this.ironStand.until <= simNow) {
      const burst: IronBurstResult = {
        skillId: this.ironStand.skillId,
        stored: this.ironStand.stored,
        damage: Math.round(this.ironStand.burstBase + this.ironStand.stored * this.ironStand.storedDamageMul),
        radiusPx: this.ironStand.radiusPx,
        staggerMs: this.ironStand.staggerMs,
        knockbackPx: this.ironStand.knockbackPx,
        heal: this.ironStand.healStoredMul ? Math.round(this.ironStand.stored * this.ironStand.healStoredMul) : undefined,
      };
      this.cooldownUntil[this.ironStand.skillId] = simNow + this.ironStand.cooldownMs;
      this.ironStand = null;
      return { ironBurst: burst };
    }
    return {};
  }

  /** Reset semua state (saat load game baru). */
  clear(): void {
    this.cooldownUntil = {};
    this.ironStand = null;
    this.shadowBuffUntil = 0;
    this.shadowBuffMul = 1;
    this.atkBuffUntil = 0;
    this.atkBuffMul = 1;
    this.justActivated = null;
    this.justActivatedUntil = 0;
  }
}