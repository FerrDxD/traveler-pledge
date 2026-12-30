import { describe, it, expect } from 'vitest';
import { loadContent } from '@/content/ContentRepository';
import { SkillProgression } from '@/game/skills/SkillProgression';

const defs = loadContent().skills;

const byTrigger = (trigger: string) => defs.filter((d) => d.trigger === trigger);

describe('SkillProgression', () => {
  it('hitungan naik per trigger yang benar; trigger lain tidak memengaruhi', () => {
    const p = new SkillProgression(defs);
    expect(p.record('raw_meat')).toEqual([]);
    expect(p.countOf('skill_acid_gut')).toBe(1);
    expect(p.record('kill')).toEqual([]);
    expect(p.countOf('skill_war_cry')).toBe(1);
    expect(p.countOf('skill_echo_slash')).toBe(0);
    expect(p.record('perfect_dodge')).toEqual([]);
    expect(p.countOf('skill_shadow_step')).toBe(1);
    expect(p.countOf('skill_iron_stand')).toBe(0);
  });

  it('level 0->1 di 50, 1->2 di 100, 2->3 di 150; tidak ada level 4', () => {
    const p = new SkillProgression(defs);
    for (let i = 0; i < 50; i++) p.record('raw_meat');
    expect(p.levelOf('skill_acid_gut')).toBe(1);
    for (let i = 0; i < 50; i++) p.record('raw_meat');
    expect(p.levelOf('skill_acid_gut')).toBe(2);
    for (let i = 0; i < 50; i++) p.record('raw_meat');
    expect(p.levelOf('skill_acid_gut')).toBe(3);
    expect(p.countOf('skill_acid_gut')).toBe(150);
  });

  it('record mengembalikan hanya id yang baru naik level pada panggilan ini', () => {
    const p = new SkillProgression(defs);
    expect(p.record('raw_meat', 49)).toEqual([]);
    expect(p.record('raw_meat', 1)).toEqual([byTrigger('raw_meat')[0]]);
    expect(p.record('raw_meat', 49)).toEqual([]);
    expect(p.record('raw_meat', 1)).toEqual([byTrigger('raw_meat')[0]]);
  });

  it('equip menolak skill terkunci/id asing; equip null selalu boleh', () => {
    const p = new SkillProgression(defs);
    expect(p.equip('skill_acid_gut')).toEqual({ ok: false, reason: 'locked' });
    expect(p.equip('skill_hantu')).toEqual({ ok: false, reason: 'unknown' });
    expect(p.equip(null)).toEqual({ ok: true });
    for (let i = 0; i < 50; i++) p.record('raw_meat');
    expect(p.equip('skill_acid_gut')).toEqual({ ok: true });
    expect(p.equipped).toBe('skill_acid_gut');
  });

  it('isUnlocked mengikuti level', () => {
    const p = new SkillProgression(defs);
    expect(p.isUnlocked('skill_acid_gut')).toBe(false);
    for (let i = 0; i < 50; i++) p.record('raw_meat');
    expect(p.isUnlocked('skill_acid_gut')).toBe(true);
    expect(p.isUnlocked('skill_war_cry')).toBe(false);
  });

  it('snapshot/load round-trip; load dengan counts kosong aman', () => {
    const p = new SkillProgression(defs);
    p.record('raw_meat');
    p.record('kill');
    const snap = p.snapshot();
    expect(snap.counts['skill_acid_gut']).toBe(1);
    expect(snap.counts['skill_war_cry']).toBe(1);
    const q = new SkillProgression(defs, snap);
    expect(q.snapshot()).toEqual(snap);
    const r = new SkillProgression(defs);
    r.load({ counts: {}, equipped: null });
    expect(r.countOf('skill_acid_gut')).toBe(0);
    expect(r.equipped).toBeNull();
  });
});
