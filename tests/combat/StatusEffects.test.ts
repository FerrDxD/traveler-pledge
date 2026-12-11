import { describe, expect, it } from 'vitest';
import {
  applyStatus,
  collectDueTicks,
  getSpeedMultiplier,
  hasStatus,
  pruneExpiredStatuses,
  type ActiveStatus,
} from '../../src/combat/StatusEffects';
import type { StatusEffectDef } from '../../src/content/schema';

const SLOW: StatusEffectDef = {
  id: 'slow',
  kind: 'modifier',
  stack: 'ignore',
  durationMs: 2000,
  speedMult: 0.2,
  affectsAttackTiming: false,
};

const POISON: StatusEffectDef = {
  id: 'poison',
  kind: 'dot',
  stack: 'refresh',
  durationMs: 8000,
  tickMs: 1000,
  tickDamage: 2,
};

const DEFS: ReadonlyMap<string, StatusEffectDef> = new Map<string, StatusEffectDef>([
  [SLOW.id, SLOW],
  [POISON.id, POISON],
]);

describe('applyStatus', () => {
  it('adds a new status with an expiry and first tick schedule', () => {
    const active: ActiveStatus[] = [];
    expect(applyStatus(active, POISON, 1000)).toBe(true);
    expect(active).toEqual([{ defId: 'poison', endsAtMs: 9000, nextTickAtMs: 2000 }]);
  });

  it('honours an explicit duration override', () => {
    const active: ActiveStatus[] = [];
    applyStatus(active, SLOW, 500, 2000);
    expect(active[0]!.endsAtMs).toBe(2500);
  });

  it('ignore stack keeps the existing instance untouched', () => {
    const active: ActiveStatus[] = [];
    applyStatus(active, SLOW, 0);
    expect(applyStatus(active, SLOW, 1000)).toBe(false);
    expect(active).toHaveLength(1);
    expect(active[0]!.endsAtMs).toBe(2000);
  });

  it('refresh stack extends expiry and resets the tick schedule', () => {
    const active: ActiveStatus[] = [];
    applyStatus(active, POISON, 0);
    expect(applyStatus(active, POISON, 3000)).toBe(true);
    expect(active).toEqual([{ defId: 'poison', endsAtMs: 11000, nextTickAtMs: 4000 }]);
  });
});

describe('status queries', () => {
  it('reports active statuses and speed multipliers, ignoring expired ones', () => {
    const active: ActiveStatus[] = [];
    applyStatus(active, SLOW, 0);
    expect(hasStatus(active, 'slow', 1999)).toBe(true);
    expect(hasStatus(active, 'slow', 2000)).toBe(false);
    expect(getSpeedMultiplier(active, DEFS, 1000)).toBeCloseTo(0.2, 10);
    expect(getSpeedMultiplier(active, DEFS, 2000)).toBe(1);
    expect(getSpeedMultiplier([], DEFS, 0)).toBe(1);
  });

  it('prunes expired statuses', () => {
    const active: ActiveStatus[] = [];
    applyStatus(active, SLOW, 0);
    applyStatus(active, POISON, 0);
    expect(pruneExpiredStatuses(active, 2000)).toBe(1);
    expect(active.map((s) => s.defId)).toEqual(['poison']);
  });

  it('collects due DoT ticks and advances the schedule without ticking at expiry', () => {
    const active: ActiveStatus[] = [];
    applyStatus(active, POISON, 0); // ticks at 1000..7000, expires 8000
    expect(collectDueTicks(active, DEFS, 2500)).toEqual([
      { defId: 'poison', damage: 2 },
      { defId: 'poison', damage: 2 },
    ]);
    expect(active[0]!.nextTickAtMs).toBe(3000);
    expect(collectDueTicks(active, DEFS, 8000)).toHaveLength(5); // 3000..7000; no tick at the 8000 expiry
  });
});
