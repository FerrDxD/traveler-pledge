import { describe, expect, it } from 'vitest';
import {
  createAttackInstance,
  cancelAttack,
  type AttackInstance,
} from '../../src/combat/AttackInstance';
import { queryThreats } from '../../src/combat/ThreatEvaluator';
import type { AttackDef } from '../../src/content/schema';
import type { Rect } from '../../src/utils/Rect';

const SLASH: AttackDef = {
  id: 'attack_demon_slash',
  windupMs: 450,
  activeMs: 120,
  recoveryMs: 400,
  power: 2,
  knockbackPx: 24,
  hitbox: { w: 28, h: 20, reach: 16 },
  telegraph: 'line',
};

function enemyAttack(
  startedAtMs: number,
  ownerRect: Rect = { x: 100, y: 100, width: 16, height: 24 },
): AttackInstance {
  return createAttackInstance({
    ownerId: 9,
    ownerTeam: 'demon',
    def: SLASH,
    facing: 'down',
    ownerRect,
    startedAtMs,
  });
}

const PLAYER_HURTBOX: Rect = { x: 104, y: 140, width: 10, height: 8 };

describe('queryThreats', () => {
  it('reports a windup attack whose hit lands within the window after the press', () => {
    const attack = enemyAttack(1000); // hitAt = 1450
    const threats = queryThreats([attack], PLAYER_HURTBOX, 'player', 1350, 160);
    expect(threats).toHaveLength(1);
    expect(threats[0]!.attack.id).toBe(attack.id);
    expect(threats[0]!.msUntilHit).toBe(100);
  });

  it('includes both window boundaries and excludes presses too early or too late', () => {
    const attack = enemyAttack(1000);
    expect(queryThreats([attack], PLAYER_HURTBOX, 'player', 1290, 160)).toHaveLength(1); // exactly 160ms before
    expect(queryThreats([attack], PLAYER_HURTBOX, 'player', 1289, 160)).toHaveLength(0); // 161ms before
    expect(queryThreats([attack], PLAYER_HURTBOX, 'player', 1449, 160)).toHaveLength(1); // last ms before hit
    expect(queryThreats([attack], PLAYER_HURTBOX, 'player', 1450, 160)).toHaveLength(0); // at hit: already active
  });

  it('ignores attacks that are active, cancelled, friendly, or miss the hurtbox', () => {
    const attack = enemyAttack(1000);
    expect(queryThreats([attack], PLAYER_HURTBOX, 'player', 1500, 160)).toHaveLength(0); // active at press (hitAt passed)

    const cancelled = enemyAttack(1000);
    cancelAttack(cancelled);
    expect(queryThreats([cancelled], PLAYER_HURTBOX, 'player', 1400, 160)).toHaveLength(0);

    const friendly = createAttackInstance({
      ownerId: 1,
      ownerTeam: 'player',
      def: SLASH,
      facing: 'down',
      ownerRect: { x: 100, y: 100, width: 16, height: 24 },
      startedAtMs: 1000,
    });
    expect(queryThreats([friendly], PLAYER_HURTBOX, 'player', 1400, 160)).toHaveLength(0);

    const farAway = enemyAttack(1000, { x: 500, y: 100, width: 16, height: 24 });
    expect(queryThreats([farAway], PLAYER_HURTBOX, 'player', 1400, 160)).toHaveLength(0);
  });

  it('uses a narrower parry window than the perfect-dodge window for the same press', () => {
    const attack = enemyAttack(1000); // hitAt 1450, press 1400 -> 50ms until hit
    const pressEarly = 1320; // 130ms until hit: inside dodge 160, outside parry 120
    expect(queryThreats([attack], PLAYER_HURTBOX, 'player', pressEarly, 160)).toHaveLength(1);
    expect(queryThreats([attack], PLAYER_HURTBOX, 'player', pressEarly, 120)).toHaveLength(0);
    expect(queryThreats([attack], PLAYER_HURTBOX, 'player', 1350, 120)).toHaveLength(1);
  });

  it('sorts threats by time until hit, then attack id', () => {
    const late = enemyAttack(1100);
    const early = enemyAttack(1000);
    const threats = queryThreats([late, early], PLAYER_HURTBOX, 'player', 1350, 300);
    expect(threats.map((t) => t.attack.id)).toEqual([early.id, late.id]);
    expect(threats.map((t) => t.msUntilHit)).toEqual([100, 200]);
  });

  it('returns no threats for non-finite press time and rejects invalid windows', () => {
    const attack = enemyAttack(1000);
    expect(queryThreats([attack], PLAYER_HURTBOX, 'player', Number.NaN, 160)).toEqual([]);
    expect(() => queryThreats([attack], PLAYER_HURTBOX, 'player', 1400, -1)).toThrow();
    expect(() => queryThreats([attack], PLAYER_HURTBOX, 'player', 1400, Number.NaN)).toThrow();
  });
});
