import { describe, expect, it } from 'vitest';
import type { AttackDef } from '../../src/content/schema';
import {
  cancelAttack,
  createAttackInstance,
  getAttackPhase,
  isAttackFinished,
} from '../../src/combat/AttackInstance';
import { intersects } from '../../src/utils/Rect';

const SLASH: AttackDef = {
  id: 'attack_player_slash',
  windupMs: 180,
  activeMs: 100,
  recoveryMs: 250,
  power: 1,
  knockbackPx: 12,
  hitbox: { w: 24, h: 20, reach: 12 },
  telegraph: 'flash',
};

const OWNER = { x: 100, y: 100, width: 16, height: 24 };

describe('createAttackInstance hitbox locking', () => {
  it('locks a hitbox in front of a right-facing owner, reach px beyond the owner edge', () => {
    const attack = createAttackInstance({
      ownerId: 1,
      ownerTeam: 'player',
      def: SLASH,
      facing: 'right',
      ownerRect: OWNER,
      startedAtMs: 1000,
    });

    // Hitbox centre at owner right (116) + reach (12); height h centered on the owner.
    expect(attack.hitbox).toEqual({ x: 116, y: 102, width: 24, height: 20 });
    expect(attack.hitAtMs).toBe(1180);
    expect(attack.phase).toBe('windup');
    expect(attack.alreadyHit.size).toBe(0);
  });

  it('locks hitboxes for the other facings, swapping w/h along the facing axis', () => {
    const down = createAttackInstance({
      ownerId: 1,
      ownerTeam: 'player',
      def: SLASH,
      facing: 'down',
      ownerRect: OWNER,
      startedAtMs: 0,
    });
    expect(down.hitbox).toEqual({ x: 98, y: 124, width: 20, height: 24 });

    const left = createAttackInstance({
      ownerId: 1,
      ownerTeam: 'player',
      def: SLASH,
      facing: 'left',
      ownerRect: OWNER,
      startedAtMs: 0,
    });
    expect(left.hitbox).toEqual({ x: 100 - 12 - 12, y: 102, width: 24, height: 20 });

    const up = createAttackInstance({
      ownerId: 1,
      ownerTeam: 'player',
      def: SLASH,
      facing: 'up',
      ownerRect: OWNER,
      startedAtMs: 0,
    });
    expect(up.hitbox).toEqual({ x: 98, y: 100 - 12 - 12, height: 24, width: 20 });
  });

  it('does not move the locked hitbox when the owner rect later changes', () => {
    const rect = { ...OWNER };
    const attack = createAttackInstance({
      ownerId: 1,
      ownerTeam: 'player',
      def: SLASH,
      facing: 'right',
      ownerRect: rect,
      startedAtMs: 0,
    });
    rect.x = 500;
    expect(attack.hitbox.x).toBe(116);
  });

  it('rejects invalid timings and owner rects', () => {
    expect(() =>
      createAttackInstance({
        ownerId: 1,
        ownerTeam: 'player',
        def: { ...SLASH, windupMs: -1 },
        facing: 'right',
        ownerRect: OWNER,
        startedAtMs: 0,
      }),
    ).toThrow();
    expect(() =>
      createAttackInstance({
        ownerId: 1,
        ownerTeam: 'player',
        def: SLASH,
        facing: 'right',
        ownerRect: { ...OWNER, width: 0 },
        startedAtMs: 0,
      }),
    ).toThrow();
    expect(() =>
      createAttackInstance({
        ownerId: 1,
        ownerTeam: 'player',
        def: SLASH,
        facing: 'right',
        ownerRect: OWNER,
        startedAtMs: Number.NaN,
      }),
    ).toThrow();
  });
});

describe('attack phase lifecycle', () => {
  const attack = createAttackInstance({
    ownerId: 7,
    ownerTeam: 'demon',
    def: SLASH,
    facing: 'down',
    ownerRect: OWNER,
    startedAtMs: 1000,
  });

  it('progresses windup -> active -> recovery at exact boundaries', () => {
    expect(getAttackPhase(attack, 1000)).toBe('windup');
    expect(getAttackPhase(attack, 1179)).toBe('windup');
    expect(getAttackPhase(attack, 1180)).toBe('active');
    expect(getAttackPhase(attack, 1279)).toBe('active');
    expect(getAttackPhase(attack, 1280)).toBe('recovery');
    expect(getAttackPhase(attack, 1529)).toBe('recovery');
    expect(isAttackFinished(attack, 1529)).toBe(false);
    expect(isAttackFinished(attack, 1530)).toBe(true);
  });

  it('stays in windup before the start and treats non-finite time as windup', () => {
    expect(getAttackPhase(attack, 900)).toBe('windup');
    expect(getAttackPhase(attack, Number.NaN)).toBe('windup');
  });

  it('keeps a cancelled attack cancelled at any time', () => {
    const cancelled = createAttackInstance({
      ownerId: 7,
      ownerTeam: 'demon',
      def: SLASH,
      facing: 'down',
      ownerRect: OWNER,
      startedAtMs: 1000,
    });
    cancelAttack(cancelled);
    expect(cancelled.phase).toBe('cancelled');
    expect(getAttackPhase(cancelled, 1100)).toBe('cancelled');
    expect(getAttackPhase(cancelled, 99999)).toBe('cancelled');
    expect(isAttackFinished(cancelled, 1100)).toBe(true);
  });
});

describe('rect intersects', () => {
  it('detects overlap and treats touching edges as no intersection', () => {
    expect(
      intersects({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 }),
    ).toBe(true);
    expect(
      intersects({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 10, height: 10 }),
    ).toBe(false);
    expect(
      intersects({ x: 0, y: 0, width: 10, height: 10 }, { x: 0, y: 10, width: 10, height: 10 }),
    ).toBe(false);
    expect(
      intersects({ x: 0, y: 0, width: 10, height: 10 }, { x: 20, y: 20, width: 10, height: 10 }),
    ).toBe(false);
  });
});
