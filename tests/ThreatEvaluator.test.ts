import { describe, it, expect } from 'vitest';
import { queryThreats } from '@/combat/ThreatEvaluator';
import type { AttackInstance } from '@/combat/AttackInstance';

function attack(hitAtMs: number, over: Partial<AttackInstance> = {}): AttackInstance {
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
    ...over,
  };
}

const hurtbox = { x: 0, y: 0, w: 10, h: 10 };

describe('queryThreats', () => {
  it('mendeteksi serangan di dalam jendela', () => {
    expect(queryThreats([attack(1000)], hurtbox, 'player', 900, 160)).toHaveLength(1);
  });
  it('mengabaikan tekan terlalu dini', () => {
    expect(queryThreats([attack(1000)], hurtbox, 'player', 700, 160)).toHaveLength(0);
  });
  it('mengabaikan tekan setelah serangan mengenai', () => {
    expect(queryThreats([attack(1000)], hurtbox, 'player', 1001, 160)).toHaveLength(0);
  });
  it('tepat di batas jendela dihitung', () => {
    expect(queryThreats([attack(1000)], hurtbox, 'player', 840, 160)).toHaveLength(1);
    expect(queryThreats([attack(1000)], hurtbox, 'player', 839, 160)).toHaveLength(0);
  });
  it('tepat pada hitAtMs (0 ms tersisa) dihitung', () => {
    expect(queryThreats([attack(1000)], hurtbox, 'player', 1000, 160)).toHaveLength(1);
  });
  it('mengabaikan serangan tim yang sama', () => {
    expect(queryThreats([attack(1000, { ownerTeam: 'player' })], hurtbox, 'player', 900, 160)).toHaveLength(0);
  });
  it('mengabaikan serangan yang bukan windup', () => {
    expect(queryThreats([attack(1000, { phase: 'active' })], hurtbox, 'player', 900, 160)).toHaveLength(0);
  });
  it('mengabaikan hitbox yang tidak mengenai target', () => {
    expect(queryThreats([attack(1000, { hitbox: { x: 100, y: 100, w: 10, h: 10 } })], hurtbox, 'player', 900, 160)).toHaveLength(0);
  });
});
