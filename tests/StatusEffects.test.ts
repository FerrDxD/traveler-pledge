import { describe, it, expect } from 'vitest';
import { StatusStore } from '@/combat/StatusEffects';
import { loadContent } from '@/content/ContentRepository';

const content = loadContent();
const make = () => new StatusStore((id) => {
  try {
    return content.status(id);
  } catch {
    return undefined;
  }
});

describe('StatusStore', () => {
  it('slow tidak bisa ditumpuk', () => {
    const s = make();
    expect(s.apply('slow', 2000)).toBe(true);
    expect(s.apply('slow', 2000)).toBe(false);
    expect(s.entries()).toHaveLength(1);
    expect(s.remaining('slow')).toBe(2000);
  });
  it('slow berdurasi 2 detik dan memperlambat 80%', () => {
    const s = make();
    s.apply('slow');
    expect(s.speedMult()).toBeCloseTo(0.2, 5);
    s.update(1999);
    expect(s.has('slow')).toBe(true);
    s.update(1);
    expect(s.has('slow')).toBe(false);
    expect(s.speedMult()).toBe(1);
  });
  it('poison tick tiap detik dan damage terakumulasi', () => {
    const s = make();
    s.apply('poison');
    expect(s.update(500)).toBe(0);
    expect(s.update(500)).toBe(2);
    expect(s.update(1000)).toBe(2);
    expect(s.update(1000)).toBe(2);
  });
  it('poison refresh memperpanjang durasi tanpa menumpuk', () => {
    const s = make();
    s.apply('poison');
    s.update(5000);
    expect(s.remaining('poison')).toBe(3000);
    expect(s.apply('poison')).toBe(true);
    expect(s.remaining('poison')).toBe(8000);
    expect(s.entries()).toHaveLength(1);
  });
  it('poison berhenti setelah 8 detik', () => {
    const s = make();
    s.apply('poison');
    let total = 0;
    for (let i = 0; i < 20; i++) total += s.update(500);
    expect(total).toBe(16); // 8 tick x 2
    expect(s.has('poison')).toBe(false);
  });
  it('paralyze menghentikan gerak (speedMult 0) dan tidak bisa ditumpuk', () => {
    const s = make();
    expect(s.apply('paralyze')).toBe(true);
    expect(s.apply('paralyze')).toBe(false);
    expect(s.speedMult()).toBe(0);
    expect(s.entries()).toHaveLength(1);
    s.update(1199);
    expect(s.has('paralyze')).toBe(true);
    s.update(1);
    expect(s.has('paralyze')).toBe(false);
    expect(s.speedMult()).toBe(1);
  });
  it('paralyze ditandai affectsAttackTiming (aksi pemain ikut terhenti)', () => {
    expect(content.status('paralyze').affectsAttackTiming).toBe(true);
  });
});
