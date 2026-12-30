import { describe, it, expect } from 'vitest';
import { SkillDefSchema } from '@/content/schema';
import { loadContent } from '@/content/ContentRepository';

const IDS = [
  'skill_acid_gut',
  'skill_iron_stand',
  'skill_echo_slash',
  'skill_shadow_step',
  'skill_war_cry',
];

const COLOR_TOKENS = ['ok', 'accent', 'stamina', 'fg', 'danger'];

// Parameter wajib setiap level + parameter khusus tingkat.
const PARAM_SETS: Record<string, { base: string[]; lv2Only?: string[]; lv3Only: string[] }> = {
  skill_acid_gut: { base: ['damageMul', 'rangePx', 'halfAngleDeg', 'poisonDps', 'poisonDurationMs'], lv3Only: ['puddleDurationMs'] },
  skill_iron_stand: {
    base: ['holdMs', 'damageTakenMul', 'burstBase', 'storedDamageMul', 'radiusPx', 'staggerMs', 'knockbackPx'],
    lv3Only: ['healStoredMul'],
  },
  skill_echo_slash: {
    base: ['damageMul', 'rangePx', 'widthPx', 'staggerMs', 'perfectWindowMs', 'perfectDamageMul', 'perfectWidthPx'],
    lv3Only: ['perfectStaminaCost'],
  },
  skill_shadow_step: {
    base: ['distancePx', 'iframesMs', 'nextDamageMul', 'buffDurationMs'],
    lv2Only: ['afterimageBlastPx', 'afterimageBlastMs'],
    lv3Only: ['perfectWindowMs', 'perfectCooldownMs'],
  },
  skill_war_cry: { base: ['radiusPx', 'staggerMs', 'atkBuffMul', 'buffDurationMs'], lv3Only: ['vulnMul', 'vulnDurationMs'] },
};

describe('SkillDefSchema dan konten skill (T2)', () => {
  it('lima skill termuat lewat loadContent()', () => {
    const c = loadContent();
    expect(c.skills.map((s) => s.id)).toEqual(IDS);
  });

  it('trigger unik untuk lima skill', () => {
    const c = loadContent();
    expect(new Set(c.skills.map((s) => s.trigger)).size).toBe(5);
  });

  it('thresholds naik [50, 100, 150]', () => {
    const c = loadContent();
    for (const s of c.skills) expect(s.thresholds).toEqual([50, 100, 150]);
  });

  it('tiap skill punya tepat 3 level', () => {
    const c = loadContent();
    for (const s of c.skills) expect(s.levels).toHaveLength(3);
  });

  it('parameter wajib per kind ada di setiap level yang relevan', () => {
    const c = loadContent();
    for (const s of c.skills) {
      const sets = PARAM_SETS[s.id];
      if (!sets) throw new Error(`param set tidak diketahui untuk ${s.id}`);
      for (let i = 0; i < s.levels.length; i++) {
        const keys = new Set(Object.keys(s.levels[i]!));
        for (const p of sets.base) expect(keys.has(p), `${s.id} level ${i} harus punya param ${p}`).toBe(true);
        if (i === 1 && sets.lv2Only) for (const p of sets.lv2Only) expect(keys.has(p), `${s.id} level 1 harus punya param ${p}`).toBe(true);
        if (i === 2 && sets.lv3Only) for (const p of sets.lv3Only) expect(keys.has(p), `${s.id} level 2 harus punya param ${p}`).toBe(true);
      }
    }
  });

  it('ikon dan warna valid', () => {
    const c = loadContent();
    for (const s of c.skills) {
      expect(s.icon).toBe(s.id);
      expect(COLOR_TOKENS).toContain(s.colorToken);
    }
  });

  it('skema menolak def tanpa field wajib', () => {
    expect(SkillDefSchema.safeParse({ name: 'x' }).success).toBe(false);
  });

  it('skema menolak thresholds tidak naik', () => {
    const c = loadContent();
    const bad = { ...c.skills[0], thresholds: [150, 100, 50] };
    expect(SkillDefSchema.safeParse(bad).success).toBe(false);
  });
});
