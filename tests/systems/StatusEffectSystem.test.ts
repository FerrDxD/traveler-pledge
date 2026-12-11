import { describe, expect, it } from 'vitest';
import type { StatusEffectDef } from '../../src/content/schema';
import type { Combatant } from '../../src/ecs/components/Combatant';
import type { Health } from '../../src/ecs/components/Health';
import type { StatusEffects } from '../../src/ecs/components/StatusEffects';
import { World } from '../../src/ecs/World';
import { StatusEffectSystem } from '../../src/systems/StatusEffectSystem';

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
const HASTE: StatusEffectDef = {
  id: 'haste',
  kind: 'modifier',
  stack: 'refresh',
  durationMs: 3000,
  speedMult: 1.5,
  affectsAttackTiming: false,
};

function setup() {
  const world = new World();
  const system = new StatusEffectSystem(
    new Map<string, StatusEffectDef>([
      [SLOW.id, SLOW],
      [POISON.id, POISON],
      [HASTE.id, HASTE],
    ]),
  );
  const entityId = world.create();
  world.add<Health>(entityId, 'health', { hp: 10, maxHp: 10 });
  world.add<Combatant>(entityId, 'combatant', {
    atk: 1,
    def: 0,
    team: 'demon',
    invulnerableUntilMs: 0,
  });
  return { world, system, entityId };
}

describe('StatusEffectSystem', () => {
  it('applies statuses through the content registry and creates the component on demand', () => {
    const { world, system, entityId } = setup();
    expect(system.apply(world, entityId, 'slow', 0)).toBe(true);
    expect(world.get<StatusEffects>(entityId, 'statusEffects')!.active).toHaveLength(1);
    expect(() => system.apply(world, entityId, 'missing_status', 0)).toThrow();
  });

  it('honours ignore stacking for slow through the system', () => {
    const { world, system, entityId } = setup();
    system.apply(world, entityId, 'slow', 0);
    expect(system.apply(world, entityId, 'slow', 1000)).toBe(false);
    expect(world.get<StatusEffects>(entityId, 'statusEffects')!.active[0]!.endsAtMs).toBe(2000);
  });

  it('provides the movement speed multiplier and prunes expired statuses on update', () => {
    const { world, system, entityId } = setup();
    system.apply(world, entityId, 'slow', 0);
    system.apply(world, entityId, 'haste', 0);
    expect(system.speedMultiplierFor(world, entityId, 1000)).toBeCloseTo(0.3, 10); // 0.2 * 1.5

    system.update(world, 2000);
    expect(system.speedMultiplierFor(world, entityId, 2000)).toBeCloseTo(1.5, 10);
    expect(world.get<StatusEffects>(entityId, 'statusEffects')!.active.map((s) => s.defId)).toEqual(
      ['haste'],
    );
  });

  it('applies poison ticks as damage on schedule and reports kills', () => {
    const { world, system, entityId } = setup();
    system.apply(world, entityId, 'poison', 0);

    expect(system.update(world, 999)).toEqual([]);
    expect(system.update(world, 1000)).toEqual([
      { entityId, defId: 'poison', damage: 2, killed: false },
    ]);
    expect(world.get<Health>(entityId, 'health')!.hp).toBe(8);

    const events = system.update(world, 4500); // ticks at 2000, 3000, 4000
    expect(events).toHaveLength(3);
    expect(events.at(-1)).toMatchObject({ damage: 2, killed: false });
    expect(world.get<Health>(entityId, 'health')!.hp).toBe(2);

    const lethal = system.update(world, 5000);
    expect(lethal).toEqual([{ entityId, defId: 'poison', damage: 2, killed: true }]);
    expect(world.get<Health>(entityId, 'health')!.hp).toBe(0);
  });

  it('does not damage invulnerable entities with DoT ticks, but still advances the schedule', () => {
    const { world, system, entityId } = setup();
    world.get<Combatant>(entityId, 'combatant')!.invulnerableUntilMs = 1500;
    system.apply(world, entityId, 'poison', 0);

    expect(system.update(world, 1000)).toEqual([]);
    expect(world.get<Health>(entityId, 'health')!.hp).toBe(10);
    // Next tick is due at 2000, after iframes end.
    expect(system.update(world, 2000)).toHaveLength(1);
    expect(world.get<Health>(entityId, 'health')!.hp).toBe(8);
  });

  it('refreshes poison duration and schedule through the system', () => {
    const { world, system, entityId } = setup();
    system.apply(world, entityId, 'poison', 0);
    system.apply(world, entityId, 'poison', 3000);
    const active = world.get<StatusEffects>(entityId, 'statusEffects')!.active;
    expect(active).toEqual([{ defId: 'poison', endsAtMs: 11000, nextTickAtMs: 4000 }]);
  });
});
