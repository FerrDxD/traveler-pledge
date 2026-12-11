import { describe, expect, it } from 'vitest';
import type { Combatant } from '../../src/ecs/components/Combatant';
import type { Health } from '../../src/ecs/components/Health';
import type { Knockback } from '../../src/ecs/components/Knockback';
import type { PlayerControl } from '../../src/ecs/components/PlayerControl';
import { World } from '../../src/ecs/World';
import { createPlayer } from '../../src/entities/createPlayer';
import { CombatSystem } from '../../src/systems/CombatSystem';
import { createStubRng } from '../../src/utils/Rng';
import type { AttackDef } from '../../src/content/schema';

const DEMON_SLASH: AttackDef = {
  id: 'attack_demon_slash',
  windupMs: 450,
  activeMs: 120,
  recoveryMs: 400,
  power: 2,
  knockbackPx: 24,
  hitbox: { w: 28, h: 20, reach: 16 },
  telegraph: 'line',
};

function setup() {
  const world = new World();
  const playerId = createPlayer(world, 100, 100);
  const enemyId = world.create(['enemy']);
  world.add(enemyId, 'transform', { x: 100, y: 130, facing: 'up' });
  world.add(enemyId, 'collider', { width: 10, height: 8, offsetX: 3, offsetY: 16, solid: true });
  world.add<Combatant>(enemyId, 'combatant', {
    atk: 5,
    def: 1,
    team: 'demon',
    invulnerableUntilMs: 0,
  });
  world.add<Health>(enemyId, 'health', { hp: 24, maxHp: 24 });
  const combat = new CombatSystem({ rng: createStubRng([0.5]), variance: 0 });
  return { world, playerId, enemyId, combat };
}

describe('CombatSystem', () => {
  it('locks the enemy hitbox at windup start and hits only during active', () => {
    const { world, playerId, enemyId, combat } = setup();
    const playerCombatant = world.get<Combatant>(playerId, 'combatant')!;
    playerCombatant.def = 1;

    const attack = combat.startAttack(world, enemyId, DEMON_SLASH, 1000);
    expect(attack).not.toBeNull();
    // Enemy collider rect is (103,146,10,8); hitbox centre 16px above it: y = 146-16-14 = 116, x centred on 108.
    expect(attack!.hitbox).toEqual({ x: 98, y: 116, width: 20, height: 28 });

    expect(combat.update(world, 1200)).toEqual([]); // windup
    const events = combat.update(world, 1450); // active begins at 1450
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ ownerId: enemyId, targetId: playerId, killed: false });
    // damage = (atk 5 + power 2) - def 1 = 6
    expect(events[0]!.damage).toBe(6);
    expect(world.get<Health>(playerId, 'health')!.hp).toBe(70 - 6);
  });

  it('hits each target once per attack and prunes finished attacks', () => {
    const { world, playerId, enemyId, combat } = setup();
    combat.startAttack(world, enemyId, DEMON_SLASH, 0);

    combat.update(world, 450);
    expect(combat.update(world, 500)).toEqual([]);
    expect(world.get<Health>(playerId, 'health')!.hp).toBe(70 - 7);

    combat.update(world, 450 + 120 + 400);
    expect(combat.activeAttacks).toHaveLength(0);
  });

  it('does not damage invulnerable targets or friendly-team targets', () => {
    const { world, playerId, enemyId, combat } = setup();
    world.get<Combatant>(playerId, 'combatant')!.invulnerableUntilMs = 10_000;
    combat.startAttack(world, enemyId, DEMON_SLASH, 0);
    combat.update(world, 450);
    expect(world.get<Health>(playerId, 'health')!.hp).toBe(70);

    const friendly = world.create();
    world.add(friendly, 'transform', { x: 100, y: 100, facing: 'down' });
    world.add(friendly, 'collider', { width: 10, height: 8, offsetX: 3, offsetY: 16, solid: true });
    world.add<Combatant>(friendly, 'combatant', {
      atk: 5,
      def: 0,
      team: 'demon',
      invulnerableUntilMs: 0,
    });
    world.add<Health>(friendly, 'health', { hp: 24, maxHp: 24 });
    combat.startAttack(world, enemyId, DEMON_SLASH, 2000);
    combat.update(world, 2450);
    expect(world.get<Health>(friendly, 'health')!.hp).toBe(24);
  });

  it('puts a hit player into hurt state and applies decaying knockback away from the attacker', () => {
    const { world, playerId, enemyId, combat } = setup();
    combat.startAttack(world, enemyId, DEMON_SLASH, 0);
    combat.update(world, 450);

    expect(world.get<PlayerControl>(playerId, 'playerControl')!.mode).toBe('hurt');
    const knockback = world.get<Knockback>(playerId, 'knockback')!;
    expect(knockback).toBeDefined();
    // Attacker below player (greater y) hits upward; knockback should push the player up (-y).
    expect(knockback.velocityY).toBeLessThan(0);
    expect(Math.abs(knockback.velocityY)).toBeCloseTo(24 / 0.15, 5);
    expect(knockback.endsAtMs).toBe(600);
  });

  it('marks killed and puts a dead player into the terminal dead state', () => {
    const { world, playerId, enemyId, combat } = setup();
    world.get<Health>(playerId, 'health')!.hp = 3;
    combat.startAttack(world, enemyId, DEMON_SLASH, 0);
    const events = combat.update(world, 450);

    expect(events[0]!.killed).toBe(true);
    expect(world.get<Health>(playerId, 'health')!.hp).toBe(0);
    expect(world.get<PlayerControl>(playerId, 'playerControl')!.mode).toBe('dead');
  });

  it('returns null when the owner has no transform/collider', () => {
    const { world, combat } = setup();
    const bare = world.create();
    expect(combat.startAttack(world, bare, DEMON_SLASH, 0)).toBeNull();
  });
});
