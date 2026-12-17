import { describe, it, expect } from 'vitest';
import { evaluateAttackPress, evaluateDash, isEngaged, engagedIds } from '@/combat/CombatActions';
import type { AttackInstance } from '@/combat/AttackInstance';
import { loadContent } from '@/content/ContentRepository';

const cfg = loadContent().combat;
const hurtbox = { x: 0, y: 0, w: 10, h: 10 };

function attack(hitAtMs: number): AttackInstance {
  return {
    id: 1,
    ownerId: 2,
    ownerTeam: 'demon',
    defId: 'attack_test',
    phase: 'windup',
    startedAtMs: 0,
    hitAtMs,
    activeUntilMs: hitAtMs + 100,
    recoveryUntilMs: hitAtMs + 500,
    hitbox: { x: 0, y: 0, w: 10, h: 10 },
    alreadyHit: new Set(),
    power: 0,
    knockbackPx: 10,
    dirX: 0,
    dirY: 1,
  };
}

function dash(o: Partial<Parameters<typeof evaluateDash>[0]> = {}) {
  return evaluateDash({
    canAct: true,
    dashReadyAtMs: 0,
    perfectDodgeReadyAtMs: 0,
    stamina: 60,
    hurtbox,
    attacks: [attack(1000)],
    config: cfg,
    pressedAtMs: 900,
    ...o,
  });
}

describe('evaluateDash', () => {
  it('dodge sempurna aktif saat ancaman dalam jendela dan cooldown selesai', () => {
    expect(dash().kind).toBe('perfectDodge');
  });
  it('dash biasa bila tidak ada ancaman', () => {
    expect(dash({ attacks: [] }).kind).toBe('dash');
  });
  it('dash biasa bila ancaman di luar jendela', () => {
    expect(dash({ pressedAtMs: 700 }).kind).toBe('dash');
  });
  it('selama cooldown 15 detik tombol menjadi dash biasa meski syarat dodge terpenuhi', () => {
    const afterUse = 900 + cfg.perfectDodge.cooldownMs;
    // ancaman baru yang mengenai 50 ms setelah tombol ditekan, masih di dalam jendela
    const later = [attack(afterUse + 50)];
    expect(dash({ perfectDodgeReadyAtMs: afterUse, attacks: later }).kind).toBe('dash');
    expect(dash({ perfectDodgeReadyAtMs: afterUse, pressedAtMs: afterUse, attacks: later }).kind).toBe('perfectDodge');
  });
  it('stamina kurang -> tidak terjadi apa-apa', () => {
    expect(dash({ stamina: cfg.dash.staminaCost - 1 }).kind).toBe('none');
  });
  it('cooldown dash aktif -> tidak terjadi apa-apa', () => {
    expect(dash({ dashReadyAtMs: 1000 }).kind).toBe('none');
  });
  it('tidak bisa bertindak -> tidak terjadi apa-apa', () => {
    expect(dash({ canAct: false }).kind).toBe('none');
  });
  it('jendela parry lebih sempit dari jendela dodge', () => {
    expect(cfg.parry.windowMs).toBeLessThan(cfg.perfectDodge.windowMs);
    expect(cfg.parry.windowMs).toBeGreaterThanOrEqual(100);
    expect(cfg.parry.windowMs).toBeLessThanOrEqual(150);
  });
});

describe('evaluateAttackPress', () => {
  it('mengembalikan ancaman saat dalam jendela parry', () => {
    const t = evaluateAttackPress({ attacks: [attack(1000)], hurtbox, pressedAtMs: 950, windowMs: cfg.parry.windowMs });
    expect(t).toHaveLength(1);
  });
  it('kosong saat terlalu dini untuk parry meski dalam jendela dodge', () => {
    const t = evaluateAttackPress({ attacks: [attack(1000)], hurtbox, pressedAtMs: 850, windowMs: cfg.parry.windowMs });
    expect(t).toHaveLength(0);
  });
  it('kosong saat sudah terlambat', () => {
    const t = evaluateAttackPress({ attacks: [attack(1000)], hurtbox, pressedAtMs: 1001, windowMs: cfg.parry.windowMs });
    expect(t).toHaveLength(0);
  });
});

describe('isEngaged / engagedIds', () => {
  it('hanya musuh yang menargetkan pemain dengan state bertarung', () => {
    expect(isEngaged({ targetIsPlayer: true, state: 'chase' })).toBe(true);
    expect(isEngaged({ targetIsPlayer: true, state: 'windup' })).toBe(true);
    expect(isEngaged({ targetIsPlayer: true, state: 'attack' })).toBe(true);
    expect(isEngaged({ targetIsPlayer: true, state: 'recover' })).toBe(true);
    expect(isEngaged({ targetIsPlayer: true, state: 'stagger' })).toBe(true);
    expect(isEngaged({ targetIsPlayer: true, state: 'idle' })).toBe(false);
    expect(isEngaged({ targetIsPlayer: true, state: 'patrol' })).toBe(false);
    expect(isEngaged({ targetIsPlayer: true, state: 'dead' })).toBe(false);
    expect(isEngaged({ targetIsPlayer: false, state: 'chase' })).toBe(false);
  });
  it('engagedIds menyaring daftar', () => {
    const states: Record<number, { targetIsPlayer: boolean; state: 'idle' | 'chase' | 'patrol' }> = {
      1: { targetIsPlayer: true, state: 'chase' },
      2: { targetIsPlayer: true, state: 'patrol' },
      3: { targetIsPlayer: false, state: 'chase' },
    };
    expect(engagedIds([1, 2, 3], (id) => states[id])).toEqual([1]);
  });
});
