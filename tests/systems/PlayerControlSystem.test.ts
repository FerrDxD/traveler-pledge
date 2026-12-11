import { describe, expect, it } from 'vitest';
import type { CombatConfig } from '../../src/content/schema';
import type { Mover } from '../../src/ecs/components/Mover';
import type { PlayerControl } from '../../src/ecs/components/PlayerControl';
import type { Stamina } from '../../src/ecs/components/Stamina';
import { World } from '../../src/ecs/World';
import { createPlayer } from '../../src/entities/createPlayer';
import { PlayerControlSystem } from '../../src/systems/PlayerControlSystem';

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

  it('canAct only in idle/move', () => {
    const { world, playerId, system, control } = setup();
    expect(system.canAct(control())).toBe(true);
    system.startAttack(world, playerId, 0, 100);
    expect(system.canAct(control())).toBe(false);
  });
});
