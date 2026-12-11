import { describe, expect, it } from 'vitest';
import { createAttackInstance } from '../../src/combat/AttackInstance';
import type { CombatConfig, StatusEffectDef } from '../../src/content/schema';
import type { Combatant } from '../../src/ecs/components/Combatant';
import type { Mover } from '../../src/ecs/components/Mover';
import type { PlayerControl } from '../../src/ecs/components/PlayerControl';
import type { Stamina } from '../../src/ecs/components/Stamina';
import { World } from '../../src/ecs/World';
import { createPlayer } from '../../src/entities/createPlayer';
import { CombatSystem } from '../../src/systems/CombatSystem';
import { PlayerControlSystem } from '../../src/systems/PlayerControlSystem';
import { createStubRng } from '../../src/utils/Rng';

function setup() {
  const world = new World();
  const playerId = createPlayer(world, 0, 0);
  const system = new PlayerControlSystem();
  const control = () => world.get<PlayerControl>(playerId, 'playerControl')!;
  return { world, playerId, system, control };
}

describe('PlayerControlSystem state machine', () => {
  it('starts idle and toggles idle/move with movement input', () => {
    const { world, playerId, system, control } = setup();
    expect(control().mode).toBe('idle');

    system.update(world, playerId, 0, { x: 1, y: 0 });
    expect(control().mode).toBe('move');

    system.update(world, playerId, 16, { x: 0, y: 0 });
    expect(control().mode).toBe('idle');
  });

  it('attacks from idle/move, blocks other actions during attack, and expires to move/idle', () => {
    const { world, playerId, system, control } = setup();

    expect(system.startAttack(world, playerId, 100, 530)).toBe(true);
    expect(control().mode).toBe('attack');
    expect(control().modeEndsAtMs).toBe(630);
    expect(system.startAttack(world, playerId, 200, 530)).toBe(false);
    expect(system.startDash(world, playerId, 200, 120)).toBe(false);

    system.update(world, playerId, 629, { x: 0, y: 1 });
    expect(control().mode).toBe('attack');
    system.update(world, playerId, 630, { x: 0, y: 1 });
    expect(control().mode).toBe('move');

    expect(system.startAttack(world, playerId, 700, 100)).toBe(true);
    system.update(world, playerId, 800, { x: 0, y: 0 });
    expect(control().mode).toBe('idle');
  });

  it('dashes from idle/move and expires independently of attack', () => {
    const { world, playerId, system, control } = setup();

    expect(system.startDash(world, playerId, 0, 120)).toBe(true);
    expect(control().mode).toBe('dash');
    expect(system.startAttack(world, playerId, 50, 100)).toBe(false);

    system.update(world, playerId, 120, { x: 0, y: 0 });
    expect(control().mode).toBe('idle');
  });

  it('hurt interrupts idle/move/attack but not dash, then expires to idle', () => {
    const { world, playerId, system, control } = setup();

    system.startAttack(world, playerId, 0, 530);
    expect(system.startHurt(world, playerId, 100)).toBe(true);
    expect(control().mode).toBe('hurt');
    expect(system.startAttack(world, playerId, 150, 100)).toBe(false);

    system.update(world, playerId, 100 + control().modeEndsAtMs - 100, { x: 0, y: 0 });
    expect(control().mode).toBe('idle');
  });

  it('does not allow hurt from dash via startHurt (perfect-dodge dash is protected by iframes upstream)', () => {
    const { world, playerId, system, control } = setup();
    system.startDash(world, playerId, 0, 120);

    expect(system.startHurt(world, playerId, 50)).toBe(false);
    expect(control().mode).toBe('dash');
  });

  it('dead is terminal: no updates or actions revive the player', () => {
    const { world, playerId, system, control } = setup();

    system.kill(world, playerId);
    expect(control().mode).toBe('dead');
    expect(system.startAttack(world, playerId, 0, 100)).toBe(false);
    expect(system.startDash(world, playerId, 0, 100)).toBe(false);
    expect(system.startHurt(world, playerId, 0)).toBe(false);

    system.update(world, playerId, 9999, { x: 1, y: 0 });
    expect(control().mode).toBe('dead');
  });

  it('dash consumes stamina, respects press-time cooldown readiness, and drives velocity', () => {
    const { world, playerId, system, control } = setup();
    const config: CombatConfig['dash'] = {
      distancePx: 48,
      durationMs: 120,
      staminaCost: 20,
      cooldownMs: 400,
    };
    const stamina = () => world.get<Stamina>(playerId, 'stamina')!;
    const mover = () => world.get<Mover>(playerId, 'mover')!;

    expect(
      system.tryDash(world, playerId, { action: 'dash', pressedAtMs: 1000 }, 1000, config, {
        x: 1,
        y: 0,
      }),
    ).toBe(true);
    expect(stamina().value).toBe(80);
    expect(control().dashReadyAtMs).toBe(1400);
    expect(control().mode).toBe('dash');
    expect(mover().velocityX).toBeCloseTo(400, 5); // 48px / 120ms
    expect(mover().velocityY).toBe(0);

    // Cooldown judged at press time: a press at 1399 executed at 1500 still rejects.
    system.update(world, playerId, 1120, { x: 0, y: 0 });
    expect(control().mode).toBe('idle');
    expect(
      system.tryDash(world, playerId, { action: 'dash', pressedAtMs: 1399 }, 1500, config, {
        x: 1,
        y: 0,
      }),
    ).toBe(false);
    expect(stamina().value).toBe(80);
    expect(
      system.tryDash(world, playerId, { action: 'dash', pressedAtMs: 1400 }, 1500, config, {
        x: 0,
        y: 0,
      }),
    ).toBe(true);
    // No move input: dash follows facing (down).
    expect(mover().velocityY).toBeCloseTo(400, 5);
    expect(stamina().value).toBe(60);
  });

  it('dash rejects without stamina charge and normalizes diagonal dash direction', () => {
    const { world, playerId, system } = setup();
    const config: CombatConfig['dash'] = {
      distancePx: 48,
      durationMs: 120,
      staminaCost: 20,
      cooldownMs: 400,
    };
    const stamina = world.get<Stamina>(playerId, 'stamina')!;
    const mover = world.get<Mover>(playerId, 'mover')!;

    stamina.value = 19;
    expect(
      system.tryDash(world, playerId, { action: 'dash', pressedAtMs: 0 }, 0, config, {
        x: 1,
        y: 1,
      }),
    ).toBe(false);
    expect(stamina.value).toBe(19);

    stamina.value = 20;
    expect(
      system.tryDash(world, playerId, { action: 'dash', pressedAtMs: 0 }, 0, config, {
        x: 1,
        y: 1,
      }),
    ).toBe(true);
    expect(Math.hypot(mover.velocityX, mover.velocityY)).toBeCloseTo(400, 5);
  });

  it('zeroes velocity while attacking and decays knockback velocity while hurt', () => {
    const { world, playerId, system, control } = setup();
    const mover = world.get<Mover>(playerId, 'mover')!;

    system.startAttack(world, playerId, 0, 530);
    system.update(world, playerId, 16, { x: 1, y: 0 });
    expect(mover.velocityX).toBe(0);

    system.startHurt(world, playerId, 100);
    world.add(playerId, 'knockback', { velocityX: 0, velocityY: -160, endsAtMs: 250 });
    system.update(world, playerId, 175, { x: 0, y: 0 });
    expect(mover.velocityY).toBeCloseTo(-80, 5); // halfway through the 150ms decay window
    system.update(world, playerId, 260, { x: 0, y: 0 });
    expect(mover.velocityY).toBe(0);
    expect(control().mode).toBe('hurt');
  });

  it('perfect dodge grants iframes from press time, slows only engaged enemies, and respects its cooldown', () => {
    const { world, playerId, system, control } = setup();
    const config: CombatConfig = {
      dash: { distancePx: 48, durationMs: 120, staminaCost: 20, cooldownMs: 400 },
      perfectDodge: {
        windowMs: 160,
        iframesMs: 350,
        cooldownMs: 15000,
        slow: { statusId: 'slow', durationMs: 2000 },
      },
      parry: { windowMs: 120, knockbackPx: 64, enemyStaggerMs: 600 },
      damage: { variance: 0.1 },
      inputBufferMs: 100,
    };
    const slowDef: StatusEffectDef = {
      id: 'slow',
      kind: 'modifier',
      stack: 'ignore',
      durationMs: 2000,
      speedMult: 0.2,
      affectsAttackTiming: false,
    };
    const statuses = new Map([[slowDef.id, slowDef]]);

    const enemyId = world.create(['enemy']);
    world.add(enemyId, 'transform', { x: 100, y: 60, facing: 'down' });
    world.add(enemyId, 'collider', { width: 10, height: 8, offsetX: 3, offsetY: 16, solid: true });
    world.add(enemyId, 'combatant', {
      atk: 5,
      def: 0,
      team: 'demon' as const,
      invulnerableUntilMs: 0,
    });
    const bystanderId = world.create(['enemy']);
    world.add(bystanderId, 'combatant', {
      atk: 5,
      def: 0,
      team: 'demon' as const,
      invulnerableUntilMs: 0,
    });

    // Player at (0,0): hurtbox (3,16,10,8). Enemy attack hitbox reaching it:
    const attack = createAttackInstance({
      ownerId: enemyId,
      ownerTeam: 'demon',
      def: {
        id: 'attack_demon_slash',
        windupMs: 450,
        activeMs: 120,
        recoveryMs: 400,
        power: 2,
        knockbackPx: 24,
        hitbox: { w: 28, h: 20, reach: 16 },
        telegraph: 'line',
      },
      facing: 'down',
      ownerRect: { x: -8, y: -40, width: 16, height: 24 },
      startedAtMs: 1000,
    });
    // hitAt = 1450; press at 1400 is 50ms before the hit -> inside the 160ms window.

    const result = system.tryPerfectDodge(
      world,
      playerId,
      { action: 'dash', pressedAtMs: 1400 },
      1400,
      config,
      { x: 0, y: 1 },
      [attack],
      [enemyId],
      statuses,
    );
    expect(result).toEqual({ dashed: true, perfect: true, enemiesSlowed: 1 });
    expect(control().mode).toBe('dash');
    expect(control().perfect).toBe(true);
    expect(world.get<Combatant>(playerId, 'combatant')!.invulnerableUntilMs).toBe(1400 + 350);
    expect(control().perfectDodgeReadyAtMs).toBe(1400 + 15000);
    expect(world.get(playerId, 'stamina')).toMatchObject({ value: 80 });

    const enemyStatuses = world.get<{ active: Array<{ defId: string }> }>(enemyId, 'statusEffects');
    expect(enemyStatuses?.active.map((s) => s.defId)).toEqual(['slow']);
    expect(world.get(bystanderId, 'statusEffects')).toBeUndefined();

    // During the 15s perfect-dodge cooldown the same press is a plain dash.
    system.update(world, playerId, 1520, { x: 0, y: 0 }); // dash ends
    const attack2 = createAttackInstance({
      ownerId: enemyId,
      ownerTeam: 'demon',
      def: attack.def,
      facing: 'down',
      ownerRect: { x: -8, y: -40, width: 16, height: 24 },
      startedAtMs: 2000,
    });
    const second = system.tryPerfectDodge(
      world,
      playerId,
      { action: 'dash', pressedAtMs: 2400 },
      2400,
      config,
      { x: 0, y: 1 },
      [attack2],
      [enemyId],
      statuses,
    );
    expect(second).toEqual({ dashed: true, perfect: false, enemiesSlowed: 0 });
    expect(world.get<Combatant>(playerId, 'combatant')!.invulnerableUntilMs).toBe(1750);
  });

  it('perfect dodge without a qualifying threat is a plain dash', () => {
    const { world, playerId, system, control } = setup();
    const config: CombatConfig = {
      dash: { distancePx: 48, durationMs: 120, staminaCost: 20, cooldownMs: 400 },
      perfectDodge: {
        windowMs: 160,
        iframesMs: 350,
        cooldownMs: 15000,
        slow: { statusId: 'slow', durationMs: 2000 },
      },
      parry: { windowMs: 120, knockbackPx: 64, enemyStaggerMs: 600 },
      damage: { variance: 0.1 },
      inputBufferMs: 100,
    };
    const result = system.tryPerfectDodge(
      world,
      playerId,
      { action: 'dash', pressedAtMs: 0 },
      0,
      config,
      { x: 1, y: 0 },
      [],
      [],
      new Map(),
    );
    expect(result).toEqual({ dashed: true, perfect: false, enemiesSlowed: 0 });
    expect(control().perfect).toBe(false);
    expect(control().perfectDodgeReadyAtMs).toBe(0);
  });

  it('parries an in-window attack: cancels it, knockbacks and staggers the attacker, and starts no player attack', () => {
    const { world, playerId, system, control } = setup();
    const combat = new CombatSystem({ rng: createStubRng([0.5]), variance: 0 });
    const config: CombatConfig = {
      dash: { distancePx: 48, durationMs: 120, staminaCost: 20, cooldownMs: 400 },
      perfectDodge: {
        windowMs: 160,
        iframesMs: 350,
        cooldownMs: 15000,
        slow: { statusId: 'slow', durationMs: 2000 },
      },
      parry: { windowMs: 120, knockbackPx: 64, enemyStaggerMs: 600 },
      damage: { variance: 0.1 },
      inputBufferMs: 100,
    };
    const slash = {
      id: 'attack_player_slash',
      windupMs: 180,
      activeMs: 100,
      recoveryMs: 250,
      power: 1,
      knockbackPx: 12,
      hitbox: { w: 24, h: 20, reach: 12 },
      telegraph: 'flash' as const,
    };
    const demonSlash = {
      id: 'attack_demon_slash',
      windupMs: 450,
      activeMs: 120,
      recoveryMs: 400,
      power: 2,
      knockbackPx: 24,
      hitbox: { w: 28, h: 20, reach: 16 },
      telegraph: 'line' as const,
    };

    const enemyId = world.create(['enemy']);
    world.add(enemyId, 'transform', { x: -8, y: -40, facing: 'down' });
    world.add(enemyId, 'collider', { width: 10, height: 8, offsetX: 3, offsetY: 16, solid: true });
    world.add(enemyId, 'combatant', {
      atk: 5,
      def: 0,
      team: 'demon' as const,
      invulnerableUntilMs: 0,
    });
    world.add(enemyId, 'health', { hp: 24, maxHp: 24 });
    // Player hurtbox (3,16,10,8); enemy hitbox from its collider facing down overlaps it. hitAt = 1450.
    const enemyAttack = combat.startAttack(world, enemyId, demonSlash, 1000)!;
    expect(enemyAttack).not.toBeNull();

    // Player faces down by default.
    const result = system.tryAttackPress(
      world,
      playerId,
      { action: 'attack', pressedAtMs: 1400 },
      1400,
      config,
      combat.activeAttacks,
      slash,
      combat,
    );
    expect(result).toEqual({ parried: true, startedAttack: false, attackerIds: [enemyId] });
    expect(enemyAttack.phase).toBe('cancelled');
    expect(control().mode).toBe('attack');
    expect(control().parry).toBe(true);
    expect(combat.activeAttacks.filter((a) => a.ownerId === playerId)).toHaveLength(0);

    const knockback = world.get<{ velocityX: number; velocityY: number; endsAtMs: number }>(
      enemyId,
      'knockback',
    )!;
    // Attacker is above the player; knockback pushes it further up (-y).
    expect(knockback.velocityY).toBeLessThan(0);
    expect(Math.hypot(knockback.velocityX, knockback.velocityY)).toBeCloseTo(64 / 0.15, 5);
    expect(knockback.endsAtMs).toBe(1550);

    const ai = world.get<{ state: string; stateEndsAtMs: number }>(enemyId, 'enemyAi')!;
    expect(ai.state).toBe('stagger');
    expect(ai.stateEndsAtMs).toBe(2000);

    // The cancelled attack never damages the player.
    expect(combat.update(world, 1450)).toEqual([]);
    expect(world.get<{ hp: number }>(playerId, 'health')!.hp).toBe(70);
  });

  it('starts a normal attack when the press is outside the parry window or no threat exists', () => {
    const { world, playerId, system, control } = setup();
    const combat = new CombatSystem({ rng: createStubRng([0.5]), variance: 0 });
    const config: CombatConfig = {
      dash: { distancePx: 48, durationMs: 120, staminaCost: 20, cooldownMs: 400 },
      perfectDodge: {
        windowMs: 160,
        iframesMs: 350,
        cooldownMs: 15000,
        slow: { statusId: 'slow', durationMs: 2000 },
      },
      parry: { windowMs: 120, knockbackPx: 64, enemyStaggerMs: 600 },
      damage: { variance: 0.1 },
      inputBufferMs: 100,
    };
    const slash = {
      id: 'attack_player_slash',
      windupMs: 180,
      activeMs: 100,
      recoveryMs: 250,
      power: 1,
      knockbackPx: 12,
      hitbox: { w: 24, h: 20, reach: 12 },
      telegraph: 'flash' as const,
    };
    const demonSlash = {
      id: 'attack_demon_slash',
      windupMs: 450,
      activeMs: 120,
      recoveryMs: 400,
      power: 2,
      knockbackPx: 24,
      hitbox: { w: 28, h: 20, reach: 16 },
      telegraph: 'line' as const,
    };

    const enemyId = world.create(['enemy']);
    world.add(enemyId, 'transform', { x: -8, y: -40, facing: 'down' });
    world.add(enemyId, 'collider', { width: 10, height: 8, offsetX: 3, offsetY: 16, solid: true });
    world.add(enemyId, 'combatant', {
      atk: 5,
      def: 0,
      team: 'demon' as const,
      invulnerableUntilMs: 0,
    });
    world.add(enemyId, 'health', { hp: 24, maxHp: 24 });
    const enemyAttack = combat.startAttack(world, enemyId, demonSlash, 1000)!;

    // 130ms before the hit: outside the 120ms parry window.
    const result = system.tryAttackPress(
      world,
      playerId,
      { action: 'attack', pressedAtMs: 1320 },
      1320,
      config,
      combat.activeAttacks,
      slash,
      combat,
    );
    expect(result.parried).toBe(false);
    expect(result.startedAttack).toBe(true);
    expect(enemyAttack.phase).not.toBe('cancelled');
    expect(control().parry).toBe(false);
    expect(control().attackDefId).toBe('attack_player_slash');
    expect(combat.activeAttacks.some((a) => a.ownerId === playerId)).toBe(true);
  });

  it('cannot parry or attack while already attacking', () => {
    const { world, playerId, system } = setup();
    const combat = new CombatSystem({ rng: createStubRng([0.5]), variance: 0 });
    const config: CombatConfig = {
      dash: { distancePx: 48, durationMs: 120, staminaCost: 20, cooldownMs: 400 },
      perfectDodge: {
        windowMs: 160,
        iframesMs: 350,
        cooldownMs: 15000,
        slow: { statusId: 'slow', durationMs: 2000 },
      },
      parry: { windowMs: 120, knockbackPx: 64, enemyStaggerMs: 600 },
      damage: { variance: 0.1 },
      inputBufferMs: 100,
    };
    const slash = {
      id: 'attack_player_slash',
      windupMs: 180,
      activeMs: 100,
      recoveryMs: 250,
      power: 1,
      knockbackPx: 12,
      hitbox: { w: 24, h: 20, reach: 12 },
      telegraph: 'flash' as const,
    };

    system.startAttack(world, playerId, 0, 530);
    const result = system.tryAttackPress(
      world,
      playerId,
      { action: 'attack', pressedAtMs: 100 },
      100,
      config,
      [],
      slash,
      combat,
    );
    expect(result).toEqual({ parried: false, startedAttack: false, attackerIds: [] });
  });

  it('canAct only in idle/move', () => {
    const { world, playerId, system, control } = setup();
    expect(system.canAct(control())).toBe(true);
    system.startAttack(world, playerId, 0, 100);
    expect(system.canAct(control())).toBe(false);
  });
});
