// Tes untuk skillRules.ts dan SkillRuntime.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { levelForCount, meatConsumption } from '@/game/skills/skillRules';
import { SkillRuntime } from '@/game/skills/SkillRuntime';
import type { SkillDef, SkillTrigger } from '@/content/schema';
import type { AcidSprayPlan, IronStandPlan, EchoSlashPlan, ShadowStepPlan, WarCryPlan } from '@/game/skills/skillRules';

// Helper: bikin SkillDef minimal untuk tes
function makeDef(overrides: Partial<SkillDef> = {}): SkillDef {
  const base = {
    id: 'skill_test',
    name: 'Test',
    shortName: 'T',
    icon: 'test',
    colorToken: 'fg' as const,
    trigger: 'kill' as SkillTrigger,
    kind: 'acid_spray' as const,
    thresholds: [50, 100, 150],
    levels: [
      { cooldownMs: 10000, staminaCost: 10, damageMul: 1, rangePx: 50, halfAngleDeg: 30, poisonDps: 1, poisonDurationMs: 5000 },
      { cooldownMs: 9000, staminaCost: 10, damageMul: 1, rangePx: 50, halfAngleDeg: 30, poisonDps: 1, poisonDurationMs: 5000 },
      { cooldownMs: 8000, staminaCost: 10, damageMul: 1, rangePx: 50, halfAngleDeg: 30, poisonDps: 1, poisonDurationMs: 5000 },
    ],
    active: { kind: 'acid_spray' as const },
  };
  return { ...base, ...overrides } as SkillDef;
}

// Level configs per skill kind (matching skills.json structure)
const acidLevels = [
  { cooldownMs: 10000, staminaCost: 10, damageMul: 1.2, rangePx: 56, halfAngleDeg: 35, poisonDps: 2, poisonDurationMs: 6000 },
  { cooldownMs: 9000, staminaCost: 10, damageMul: 1.2, rangePx: 68, halfAngleDeg: 35, poisonDps: 3, poisonDurationMs: 6000 },
  { cooldownMs: 8000, staminaCost: 10, damageMul: 1.4, rangePx: 76, halfAngleDeg: 35, poisonDps: 3, poisonDurationMs: 6000, puddleDurationMs: 3000 },
];

const ironLevels = [
  { cooldownMs: 10000, staminaCost: 10, holdMs: 1000, damageTakenMul: 0.5, burstBase: 8, storedDamageMul: 1.0, radiusPx: 56, staggerMs: 500, knockbackPx: 24 },
  { cooldownMs: 9000, staminaCost: 10, holdMs: 1000, damageTakenMul: 0.35, burstBase: 12, storedDamageMul: 1.2, radiusPx: 56, staggerMs: 500, knockbackPx: 24 },
  { cooldownMs: 8000, staminaCost: 10, holdMs: 1000, damageTakenMul: 0.35, burstBase: 16, storedDamageMul: 1.4, radiusPx: 56, staggerMs: 500, knockbackPx: 24, healStoredMul: 0.25 },
];

const echoLevels = [
  { cooldownMs: 10000, staminaCost: 10, damageMul: 1.5, rangePx: 96, widthPx: 40, staggerMs: 400, perfectWindowMs: 2500, perfectDamageMul: 1.5, perfectWidthPx: 56 },
  { cooldownMs: 9000, staminaCost: 10, damageMul: 1.8, rangePx: 104, widthPx: 40, staggerMs: 400, perfectWindowMs: 2500, perfectDamageMul: 1.8, perfectWidthPx: 56 },
  { cooldownMs: 8000, staminaCost: 10, damageMul: 2.0, rangePx: 104, widthPx: 56, staggerMs: 400, perfectWindowMs: 2500, perfectDamageMul: 2.1, perfectWidthPx: 56, perfectStaminaCost: 0 },
];

const shadowLevels = [
  { cooldownMs: 10000, staminaCost: 10, distancePx: 64, iframesMs: 250, nextDamageMul: 1.3, buffDurationMs: 2000 },
  { cooldownMs: 9000, staminaCost: 10, distancePx: 76, iframesMs: 250, nextDamageMul: 1.3, buffDurationMs: 2000, afterimageBlastPx: 24, afterimageBlastMs: 1000 },
  { cooldownMs: 8000, staminaCost: 10, distancePx: 88, iframesMs: 250, nextDamageMul: 1.3, buffDurationMs: 2000, perfectWindowMs: 1000, perfectCooldownMs: 3000 },
];

const warLevels = [
  { cooldownMs: 10000, staminaCost: 10, radiusPx: 72, staggerMs: 600, atkBuffMul: 1.25, buffDurationMs: 5000 },
  { cooldownMs: 9000, staminaCost: 10, radiusPx: 88, staggerMs: 600, atkBuffMul: 1.3, buffDurationMs: 6000 },
  { cooldownMs: 8000, staminaCost: 10, radiusPx: 100, staggerMs: 600, atkBuffMul: 1.25, buffDurationMs: 5000, vulnMul: 1.25, vulnDurationMs: 3000 },
];

const allDefs = [
  makeDef({ id: 'skill_test', levels: acidLevels, active: { kind: 'acid_spray' }, kind: 'acid_spray' }),
  makeDef({ id: 'skill_locked', levels: acidLevels, active: { kind: 'acid_spray' }, kind: 'acid_spray' }),
  makeDef({ id: 'skill_unequipped', levels: acidLevels, active: { kind: 'acid_spray' }, kind: 'acid_spray' }),
  makeDef({ id: 'skill_cd', levels: acidLevels, active: { kind: 'acid_spray' }, kind: 'acid_spray' }),
  makeDef({ id: 'skill_stam', levels: acidLevels.map(l => ({ ...l, staminaCost: 50 })), active: { kind: 'acid_spray' }, kind: 'acid_spray' }),
  makeDef({ id: 'skill_para', levels: acidLevels, active: { kind: 'acid_spray' }, kind: 'acid_spray' }),
  makeDef({ id: 'skill_iron', levels: ironLevels, active: { kind: 'iron_stand' }, kind: 'iron_stand' }),
  makeDef({ id: 'skill_ok', levels: acidLevels, active: { kind: 'acid_spray' }, kind: 'acid_spray' }),
  makeDef({ id: 'skill_acid', levels: acidLevels, active: { kind: 'acid_spray' }, kind: 'acid_spray' }),
  makeDef({ id: 'skill_echo', levels: echoLevels, active: { kind: 'echo_slash' }, kind: 'echo_slash' }),
  makeDef({ id: 'skill_shadow', levels: shadowLevels, active: { kind: 'shadow_step' }, kind: 'shadow_step' }),
  makeDef({ id: 'skill_war', levels: warLevels, active: { kind: 'war_cry' }, kind: 'war_cry' }),
];

describe('skillRules', () => {
  describe('levelForCount', () => {
    it('level 0 di bawah ambang pertama', () => {
      const def = makeDef({ thresholds: [50, 100, 150] });
      expect(levelForCount(def, 0)).toBe(0);
      expect(levelForCount(def, 49)).toBe(0);
    });

    it('level 1 di ambang pertama', () => {
      const def = makeDef({ thresholds: [50, 100, 150] });
      expect(levelForCount(def, 50)).toBe(1);
      expect(levelForCount(def, 99)).toBe(1);
    });

    it('level 2 di ambang kedua', () => {
      const def = makeDef({ thresholds: [50, 100, 150] });
      expect(levelForCount(def, 100)).toBe(2);
      expect(levelForCount(def, 149)).toBe(2);
    });

    it('level 3 di ambang ketiga', () => {
      const def = makeDef({ thresholds: [50, 100, 150] });
      expect(levelForCount(def, 150)).toBe(3);
      expect(levelForCount(def, 999)).toBe(3);
    });

    it('bekerja dengan ambang custom', () => {
      const def = makeDef({ thresholds: [10, 20, 30] });
      expect(levelForCount(def, 9)).toBe(0);
      expect(levelForCount(def, 10)).toBe(1);
      expect(levelForCount(def, 20)).toBe(2);
      expect(levelForCount(def, 30)).toBe(3);
    });
  });

  describe('meatConsumption (pasif Perut Iblis)', () => {
    it('Lv0: poison normal, tidak heal', () => {
      const res = meatConsumption(0);
      expect(res.statusId).toBe('poison');
      expect(res.durationMul).toBe(1);
      expect(res.heal).toBe(0);
    });

    it('Lv1: poison durasi setengah', () => {
      const res = meatConsumption(1);
      expect(res.statusId).toBe('poison');
      expect(res.durationMul).toBe(0.5);
      expect(res.heal).toBe(0);
    });

    it('Lv2: tanpa status', () => {
      const res = meatConsumption(2);
      expect(res.statusId).toBeNull();
      expect(res.durationMul).toBe(1);
      expect(res.heal).toBe(0);
    });

    it('Lv3: tanpa status + heal 8', () => {
      const res = meatConsumption(3);
      expect(res.statusId).toBeNull();
      expect(res.durationMul).toBe(1);
      expect(res.heal).toBe(8);
    });
  });
});

describe('SkillRuntime', () => {
  let runtime: SkillRuntime;
  const now = 10000;

  beforeEach(() => {
    runtime = new SkillRuntime(allDefs);
  });

  describe('cooldown & activation', () => {
    it('canActivate: skill terkunci → locked', () => {
      const prog = { levelOf: () => 0, equipped: null, countOf: () => 0 } as any;
      const ctx = makeCtx({ now, stamina: 100 });
      expect(runtime.canActivate(prog, 'skill_locked', ctx)).toEqual({ ok: false, reason: 'locked' });
    });

    it('canActivate: skill tidak terpasang → unequipped', () => {
      const prog = { levelOf: () => 1, equipped: null, countOf: () => 50 } as any;
      const ctx = makeCtx({ now, stamina: 100 });
      expect(runtime.canActivate(prog, 'skill_unequipped', ctx)).toEqual({ ok: false, reason: 'unequipped' });
    });

    it('canActivate: cooldown aktif → cooldown', () => {
      const prog = { levelOf: () => 1, equipped: 'skill_cd', countOf: () => 50 } as any;
      const ctx = makeCtx({ now, stamina: 100 });
      const plan = runtime.plan(prog, 'skill_cd', ctx);
      expect(plan.ok).toBe(true);
      if (plan.ok) runtime.confirmActivated('skill_cd', now, plan.plan, plan.cooldownMs, plan.level);
      expect(runtime.canActivate(prog, 'skill_cd', ctx)).toEqual({ ok: false, reason: 'cooldown' });
    });

    it('canActivate: stamina kurang → stamina', () => {
      const prog = { levelOf: () => 1, equipped: 'skill_stam', countOf: () => 50 } as any;
      const ctx = makeCtx({ now, stamina: 10 });
      expect(runtime.canActivate(prog, 'skill_stam', ctx)).toEqual({ ok: false, reason: 'stamina' });
    });

    it('canActivate: lumpuh → paralyzed (kecuali iron_stand Lv3)', () => {
      const prog = { levelOf: () => 1, equipped: 'skill_para', countOf: () => 50 } as any;
      const ctx = makeCtx({ now, stamina: 100, isParalyzed: true });
      expect(runtime.canActivate(prog, 'skill_para', ctx)).toEqual({ ok: false, reason: 'paralyzed' });
    });

    it('canActivate: iron_stand Lv3 boleh saat lumpuh', () => {
      const prog = { levelOf: () => 3, equipped: 'skill_iron', countOf: () => 150 } as any;
      const ctx = makeCtx({ now, stamina: 100, isParalyzed: true });
      expect(runtime.canActivate(prog, 'skill_iron', ctx)).toEqual({ ok: true });
    });

    it('canActivate: semua syarat terpenuhi → ok', () => {
      const prog = { levelOf: () => 1, equipped: 'skill_ok', countOf: () => 50 } as any;
      const ctx = makeCtx({ now, stamina: 100 });
      expect(runtime.canActivate(prog, 'skill_ok', ctx)).toEqual({ ok: true });
    });
  });

  describe('plan per kind', () => {
    const prog1 = (id: string) => ({ levelOf: () => 1, equipped: id, countOf: () => 50 } as any);
    const prog2 = (id: string) => ({ levelOf: () => 2, equipped: id, countOf: () => 100 } as any);
    const prog3 = (id: string) => ({ levelOf: () => 3, equipped: id, countOf: () => 150 } as any);

    it('acid_spray: level 1 menghasilkan parameter benar', () => {
      const ctx = makeCtx({ now, stamina: 100, playerAtk: 20, facing: 'right' });
      const res = runtime.plan(prog1('skill_acid'), 'skill_acid', ctx);
      expect(res.ok).toBe(true);
      if (res.ok && res.plan.kind === 'acid_spray') {
        const p = res.plan as AcidSprayPlan;
        expect(p.damageMul).toBe(1.2);
        expect(p.rangePx).toBe(56);
        expect(p.halfAngleDeg).toBe(35);
        expect(p.poisonDps).toBe(2);
        expect(p.poisonDurationMs).toBe(6000);
        expect(res.staminaCost).toBe(10);
        expect(res.cooldownMs).toBe(10000);
      }
    });

    it('iron_stand: level 1 parameter benar', () => {
      const ctx = makeCtx({ now, stamina: 100 });
      const res = runtime.plan(prog1('skill_iron'), 'skill_iron', ctx);
      expect(res.ok).toBe(true);
      if (res.ok && res.plan.kind === 'iron_stand') {
        const p = res.plan as IronStandPlan;
        expect(p.holdMs).toBe(1000);
        expect(p.damageTakenMul).toBe(0.5);
        expect(p.burstBase).toBe(8);
        expect(p.storedDamageMul).toBe(1.0);
        expect(p.radiusPx).toBe(56);
      }
    });

    it('echo_slash: level 1 parameter benar + perfect window', () => {
      const ctx = makeCtx({ now, stamina: 100, playerAtk: 20, facing: 'right', lastParryAt: now - 1000 });
      const res = runtime.plan(prog1('skill_echo'), 'skill_echo', ctx);
      expect(res.ok).toBe(true);
      if (res.ok && res.plan.kind === 'echo_slash') {
        const p = res.plan as EchoSlashPlan;
        // echo_slash with perfect parry gets damageMul * perfectDamageMul = 1.5 * 1.5 = 2.25
        expect(p.damageMul).toBe(2.25);
        expect(p.isPerfect).toBe(true);
        expect(p.perfectWindowMs).toBe(2500);
        expect(p.perfectDamageMul).toBe(1.5);
        expect(res.staminaCost).toBe(10);
      }
    });

    it('echo_slash: Lv3 perfect memakai staminaCost 0', () => {
      const ctx = makeCtx({ now, stamina: 0, playerAtk: 20, facing: 'right', lastParryAt: now - 500 });
      const res = runtime.plan(prog3('skill_echo'), 'skill_echo', ctx);
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.staminaCost).toBe(0);
        expect(res.plan.kind).toBe('echo_slash');
      }
    });

    it('shadow_step: level 1 parameter benar', () => {
      const ctx = makeCtx({ now, stamina: 100, facing: 'right' });
      const res = runtime.plan(prog1('skill_shadow'), 'skill_shadow', ctx);
      expect(res.ok).toBe(true);
      if (res.ok && res.plan.kind === 'shadow_step') {
        const p = res.plan as ShadowStepPlan;
        expect(p.distancePx).toBe(64);
        expect(p.iframesMs).toBe(250);
        expect(p.nextDamageMul).toBe(1.3);
        expect(p.buffDurationMs).toBe(2000);
        expect(p.perfectReset).toBe(false);
      }
    });

    it('shadow_step: perfect dodge reset ditandai di plan Lv3', () => {
      const ctx = makeCtx({ now, stamina: 100, facing: 'up', lastPerfectDodgeAt: now - 200 });
      const res = runtime.plan(prog3('skill_shadow'), 'skill_shadow', ctx);
      expect(res.ok).toBe(true);
      if (res.ok && res.plan.kind === 'shadow_step') {
        expect(res.plan.perfectReset).toBe(true);
        expect(res.plan.perfectCooldownMs).toBe(3000);
      }
    });

    it('war_cry: level 1 parameter benar', () => {
      const ctx = makeCtx({ now, stamina: 100 });
      const res = runtime.plan(prog1('skill_war'), 'skill_war', ctx);
      expect(res.ok).toBe(true);
      if (res.ok && res.plan.kind === 'war_cry') {
        const p = res.plan as WarCryPlan;
        expect(p.radiusPx).toBe(72);
        expect(p.staggerMs).toBe(600);
        expect(p.atkBuffMul).toBe(1.25);
        expect(p.buffDurationMs).toBe(5000);
      }
    });
  });

  describe('cooldown management', () => {
    it('confirmActivated memasang cooldown', () => {
      const prog = { levelOf: () => 1, equipped: 'skill_ok', countOf: () => 50 } as any;
      const ctx = makeCtx({ now, stamina: 100 });
      const plan = runtime.plan(prog, 'skill_ok', ctx);
      expect(plan.ok).toBe(true);
      if (plan.ok) runtime.confirmActivated('skill_ok', now, plan.plan, plan.cooldownMs, plan.level);
      const ctx2 = makeCtx({ now: now + 1000, stamina: 100 });
      expect(runtime.canActivate(prog, 'skill_ok', ctx2)).toEqual({ ok: false, reason: 'cooldown' });
    });

    it('cooldown habis setelah waktu lewat', () => {
      const prog = { levelOf: () => 1, equipped: 'skill_ok', countOf: () => 50 } as any;
      const ctx = makeCtx({ now, stamina: 100 });
      const plan = runtime.plan(prog, 'skill_ok', ctx);
      expect(plan.ok).toBe(true);
      if (plan.ok) runtime.confirmActivated('skill_ok', now, plan.plan, plan.cooldownMs, plan.level);
      const ctx2 = makeCtx({ now: now + 11000, stamina: 100 });
      expect(runtime.canActivate(prog, 'skill_ok', ctx2)).toEqual({ ok: true });
    });

    it('Iron Stand tidak mulai cooldown saat aktivasi, tapi saat window selesai', () => {
      const prog = { levelOf: () => 1, equipped: 'skill_iron', countOf: () => 50 } as any;
      const ctx = makeCtx({ now, stamina: 100 });
      const plan = runtime.plan(prog, 'skill_iron', ctx);
      expect(plan.ok).toBe(true);
      if (plan.ok) runtime.confirmActivated('skill_iron', now, plan.plan, plan.cooldownMs, plan.level);
      // Masih dalam window hold: tidak boleh re-activate (window aktif).
      expect(runtime.canActivate(prog, 'skill_iron', makeCtx({ now: now + 500, stamina: 100 }))).toEqual({ ok: false, reason: 'cooldown' });
      // Window selesai -> burst + cooldown mulai.
      const burst = runtime.tick(now + 1000);
      expect(burst.ironBurst).toBeDefined();
      expect(runtime.canActivate(prog, 'skill_iron', makeCtx({ now: now + 1001, stamina: 100 }))).toEqual({ ok: false, reason: 'cooldown' });
      // Setelah cooldown selesai.
      expect(runtime.canActivate(prog, 'skill_iron', makeCtx({ now: now + 11001, stamina: 100 }))).toEqual({ ok: true });
    });
  });

  describe('iron_stand: akumulasi damage & ledakan', () => {
    it('recordIncoming menambah damage selama window', () => {
      const prog = { levelOf: () => 1, equipped: 'skill_iron', countOf: () => 50 } as any;
      const plan = runtime.plan(prog, 'skill_iron', makeCtx({ now, stamina: 100 }));
      expect(plan.ok).toBe(true);
      if (plan.ok) runtime.confirmActivated('skill_iron', now, plan.plan, plan.cooldownMs, plan.level);
      runtime.recordIncoming(20, now + 100);
      runtime.recordIncoming(15, now + 200);
      const res = runtime.tick(now + 1000);
      expect(res.ironBurst).toBeDefined();
      expect(res.ironBurst?.stored).toBe(35);
      expect(res.ironBurst?.damage).toBe(Math.round(8 + 35 * 1.0));
    });

    it('damage di luar window tidak terakumulasi', () => {
      const prog = { levelOf: () => 1, equipped: 'skill_iron', countOf: () => 50 } as any;
      const plan = runtime.plan(prog, 'skill_iron', makeCtx({ now, stamina: 100 }));
      expect(plan.ok).toBe(true);
      if (plan.ok) runtime.confirmActivated('skill_iron', now, plan.plan, plan.cooldownMs, plan.level);
      runtime.recordIncoming(20, now + 100);
      const res = runtime.tick(now + 1000);
      expect(res.ironBurst?.stored).toBe(20);
      // setelah burst/window selesai, tidak ada state untuk menampung damage
      runtime.recordIncoming(10, now + 1200);
      const res2 = runtime.tick(now + 1200);
      expect(res2.ironBurst).toBeUndefined();
    });

    it('tick sebelum window habis tidak produce burst', () => {
      const prog = { levelOf: () => 1, equipped: 'skill_iron', countOf: () => 50 } as any;
      const plan = runtime.plan(prog, 'skill_iron', makeCtx({ now, stamina: 100 }));
      expect(plan.ok).toBe(true);
      if (plan.ok) runtime.confirmActivated('skill_iron', now, plan.plan, plan.cooldownMs, plan.level);
      runtime.recordIncoming(20, now + 100);
      const res = runtime.tick(now + 500);
      expect(res.ironBurst).toBeUndefined();
    });

    it('Lv3 heal dari stored damage', () => {
      const prog = { levelOf: () => 3, equipped: 'skill_iron', countOf: () => 150 } as any;
      const plan = runtime.plan(prog, 'skill_iron', makeCtx({ now, stamina: 100 }));
      expect(plan.ok).toBe(true);
      if (plan.ok) runtime.confirmActivated('skill_iron', now, plan.plan, plan.cooldownMs, plan.level);
      runtime.recordIncoming(40, now + 100);
      const res = runtime.tick(now + 1000);
      expect(res.ironBurst).toBeDefined();
      expect(res.ironBurst?.heal).toBe(10); // 25% dari stored
      expect(res.ironBurst?.damage).toBe(Math.round(16 + 40 * 1.4));
    });
  });

  describe('shadow_step: buff serangan', () => {
    it('consumeShadowBuff memberi multiplier sekali lalu hangus', () => {
      const prog = { levelOf: () => 1, equipped: 'skill_shadow', countOf: () => 50 } as any;
      const ctx = makeCtx({ now, stamina: 100, facing: 'right' });
      const plan = runtime.plan(prog, 'skill_shadow', ctx);
      expect(plan.ok).toBe(true);
      if (plan.ok) runtime.confirmActivated('skill_shadow', now, plan.plan, plan.cooldownMs, plan.level);
      const mul1 = runtime.consumeShadowBuff(now + 100);
      const mul2 = runtime.consumeShadowBuff(now + 200);
      expect(mul1).toBeGreaterThan(1);
      expect(mul2).toBe(1); // sudah dikonsumsi
    });

    it('attackMultiplier menggabungkan shadow + war cry', () => {
      const prog = { levelOf: () => 1, equipped: 'skill_shadow', countOf: () => 50 } as any;
      const ctx = makeCtx({ now, stamina: 100, facing: 'right' });
      const shadow = runtime.plan(prog, 'skill_shadow', ctx);
      expect(shadow.ok).toBe(true);
      if (shadow.ok) runtime.confirmActivated('skill_shadow', now, shadow.plan, shadow.cooldownMs, shadow.level);
      // war cry
      const progWar = { levelOf: () => 1, equipped: 'skill_war', countOf: () => 50 } as any;
      const war = runtime.plan(progWar, 'skill_war', ctx);
      expect(war.ok).toBe(true);
      if (war.ok) runtime.confirmActivated('skill_war', now, war.plan, war.cooldownMs, war.level);
      const mul = runtime.attackMultiplier(now + 100);
      expect(mul).toBeCloseTo(1.3 * 1.25, 5);
    });
  });

  describe('clear', () => {
    it('clear mereset semua state', () => {
      const prog = { levelOf: () => 1, equipped: 'skill_ok', countOf: () => 50 } as any;
      const ctx = makeCtx({ now, stamina: 100 });
      const plan = runtime.plan(prog, 'skill_ok', ctx);
      expect(plan.ok).toBe(true);
      if (plan.ok) runtime.confirmActivated('skill_ok', now, plan.plan, plan.cooldownMs, plan.level);
      runtime.clear();
      const ctx2 = makeCtx({ now: now + 1000, stamina: 100 });
      expect(runtime.canActivate(prog, 'skill_ok', ctx2)).toEqual({ ok: true });
      expect(runtime.consumeShadowBuff(now)).toBe(1);
    });
  });
});

// Helper untuk bikin context
function makeCtx(overrides: Partial<{
  now: number;
  simNow: number;
  stamina: number;
  playerAtk: number;
  facing: 'up' | 'down' | 'left' | 'right';
  dirX: number;
  dirY: number;
  lastParryAt: number | null;
  lastPerfectDodgeAt: number | null;
  isParalyzed: boolean;
}> = {}) {
  const baseNow = overrides.now ?? 10000;
  const facing = overrides.facing ?? 'right';
  const dirX = overrides.dirX ?? (facing === 'left' ? -1 : facing === 'right' ? 1 : 0);
  const dirY = overrides.dirY ?? (facing === 'up' ? -1 : facing === 'down' ? 1 : 0);
  return {
    now: baseNow,
    simNow: overrides.simNow ?? baseNow,
    stamina: overrides.stamina ?? 100,
    playerAtk: overrides.playerAtk ?? 20,
    facing,
    dirX,
    dirY,
    lastParryAt: overrides.lastParryAt ?? null,
    lastPerfectDodgeAt: overrides.lastPerfectDodgeAt ?? null,
    isParalyzed: overrides.isParalyzed ?? false,
  };
}