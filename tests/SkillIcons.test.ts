import { describe, it, expect } from 'vitest';
import {
  SKILL_ICON_NAMES,
  SKILL_COLORS,
  iconSvg,
  type IconName,
} from '@/ui/skillIcons';

const SKILL_IDS = [
  'skill_acid_gut',
  'skill_iron_stand',
  'skill_echo_slash',
  'skill_shadow_step',
  'skill_war_cry',
] as const;

const ALL_ICONS: IconName[] = [...SKILL_IDS, 'sword', 'chat'];

describe('skillIcons (T6)', () => {
  it('memiliki 7 nama ikon (5 skill + sword + chat)', () => {
    expect(SKILL_ICON_NAMES).toHaveLength(7);
    for (const id of SKILL_IDS) expect(SKILL_ICON_NAMES).toContain(id);
  });

  for (const name of ALL_ICONS) {
    it(`ikon ${name} menghasilkan <svg> dengan viewBox + xmlns, tanpa http eksternal/<image>`, () => {
      const svg = iconSvg(name);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain('viewBox');
      expect(svg).toContain('xmlns');
      expect(svg).not.toMatch(/src=|href=/i);
      expect(svg).not.toContain('<image');
      const withoutXmlns = svg.replace(/xmlns="[^"]*"/, '');
      expect(withoutXmlns).not.toContain('http');
    });
  }

  it('warna SKILL_COLORS memakai hex token yang diharapkan', () => {
    // token UI: ok #7ed47e, accent #f2c14e, stamina #5fb8d6, fg #e6f2ea (+aksen meta #9cb5a6), danger #e2654f
    expect(SKILL_COLORS.skill_acid_gut.toUpperCase()).toBe('#7ED47E');
    expect(SKILL_COLORS.skill_iron_stand.toUpperCase()).toBe('#F2C14E');
    expect(SKILL_COLORS.skill_echo_slash.toUpperCase()).toBe('#5FB8D6');
    expect(SKILL_COLORS.skill_shadow_step.toUpperCase()).toBe('#E6F2EA');
    expect(SKILL_COLORS.skill_war_cry.toUpperCase()).toBe('#E2654F');
    for (const name of SKILL_IDS) {
      expect(iconSvg(name)).toContain(SKILL_COLORS[name].toLowerCase());
    }
  });

  it('ikon sword dan chat berbeda bentuk', () => {
    expect(iconSvg('sword')).not.toBe(iconSvg('chat'));
  });

  it('ukuran default 24 dan override dihormati', () => {
    expect(iconSvg('sword')).toContain('width="24"');
    expect(iconSvg('sword', { size: 48 })).toContain('width="48"');
    expect(iconSvg('skill_war_cry', { size: 64 })).toContain('height="64"');
  });
});
