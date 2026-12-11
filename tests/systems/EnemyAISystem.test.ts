import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loadContent';
import type { EnemyAi } from '../../src/ecs/components/EnemyAi';
import type { Health } from '../../src/ecs/components/Health';
import type { Mover } from '../../src/ecs/components/Mover';
import type { Transform } from '../../src/ecs/components/Transform';
import { World } from '../../src/ecs/World';
import { createEnemy } from '../../src/entities/createEnemy';
import { createPlayer } from '../../src/entities/createPlayer';
import { CombatSystem } from '../../src/systems/CombatSystem';
import { EnemyAISystem, getEngagedEnemyIds } from '../../src/systems/EnemyAISystem';
import { PlayerControlSystem } from '../../src/systems/PlayerControlSystem';
import { StatusEffectSystem } from '../../src/systems/StatusEffectSystem';
import { createStubRng } from '../../src/utils/Rng';
import { resolveParry } from '../../src/combat/Parry';

function setup(enemyX = 0, enemyY = 0, playerX = 300, playerY = 0) {
  const world = new World();
  const content = loadContent();
  const playerId = createPlayer(world, playerX, playerY);
  const slime = content.enemy('enemy_slime');
  const enemyId = createEnemy(world, slime, enemyX, enemyY);
  const combat = new CombatSystem({ rng: createStubRng([0.5]), variance: 0 });
  const statuses = new StatusEffectSystem(new Map(content.statuses().map((s) => [s.id, s])));
  const ai = new EnemyAISystem({
    combat,
    enemyDefs: new Map(content.enemies().map((e) => [e.id, e])),
    attackDefs: new Map(content.attacks().map((a) => [a.id, a])),
    statuses,
  });
  const enemyAi = () => world.get<EnemyAi>(enemyId, 'enemyAi')!;
  const mover = () => world.get<Mover>(enemyId, 'mover')!;
  const playerTransform = () => world.get<Transform>(playerId, 'transform')!;
  return {
    world,
    content,
    playerId,
    enemyId,
    combat,
    statuses,
    ai,
    enemyAi,
    mover,
    playerTransform,
  };
}

describe('createEnemy', () => {
  it('composes an enemy entity from its content definition', () => {
    const { world, enemyId } = setup();
    expect(world.getEntity(enemyId)?.tags.has('enemy')).toBe(true);
    expect(world.get(enemyId, 'health')).toMatchObject({ hp: 12, maxHp: 12 });
    expect(world.get(enemyId, 'combatant')).toMatchObject({ atk: 3, def: 0, team: 'demon' });
    expect(world.get(enemyId, 'mover')).toMatchObject({ speed: 40 });
    expect(world.get(enemyId, 'enemyAi')).toMatchObject({ state: 'idle', defId: 'enemy_slime' });
  });
});

describe('EnemyAISystem', () => {
  it('idles briefly then patrols toward the next patrol point', () => {
    const { world, ai, enemyAi, mover, playerId, enemyId } = setup();
    ai.update(world, 0, playerId);
    expect(enemyAi().state).toBe('idle');
    expect(mover().velocityX).toBe(0);

    ai.update(world, 1000, playerId);
    expect(enemyAi().state).toBe('patrol');
    expect(enemyId).toBeGreaterThan(0);
    expect(Math.hypot(mover().velocityX, mover().velocityY)).toBeCloseTo(40, 5);
  });

  it('chases when the player enters aggro radius and gives up when the player escapes far', () => {
    const { world, ai, enemyAi, mover, playerId, playerTransform } = setup(0, 0, 60, 0);
    ai.update(world, 0, playerId);
    expect(enemyAi().state).toBe('chase');
    expect(enemyAi().targetId).toBe(playerId);
    expect(mover().velocityX).toBeGreaterThan(0);
    expect(getEngagedEnemyIds(world, playerId)).toHaveLength(1);

    playerTransform().x = 500;
    ai.update(world, 16, playerId);
    expect(enemyAi().state).toBe('idle');
    expect(enemyAi().targetId).toBeUndefined();
    expect(getEngagedEnemyIds(world, playerId)).toHaveLength(0);
  });

  it('runs windup -> attack -> recover -> chase with one locked attack instance', () => {
    const { world, ai, enemyAi, mover, playerId, playerTransform, combat } = setup(0, 0, 10, 0);
    // Slime attack range is 18 (centre distance); player adjacent.
    ai.update(world, 0, playerId);
    expect(enemyAi().state).toBe('windup');
    expect(combat.activeAttacks).toHaveLength(1);
    expect(mover().velocityX).toBe(0);

    ai.update(world, 200, playerId);
    expect(enemyAi().state).toBe('windup');
    expect(combat.activeAttacks).toHaveLength(1);

    ai.update(world, 450, playerId);
    expect(enemyAi().state).toBe('attack');

    ai.update(world, 570, playerId);
    expect(enemyAi().state).toBe('recover');

    ai.update(world, 970, playerId);
    expect(enemyAi().state).toBe('chase');
    expect(playerTransform().x).toBe(10);
  });

  it('stagger overrides the attack cycle until it expires, then resumes chase', () => {
    const { world, ai, enemyAi, playerId, enemyId, combat } = setup(0, 0, 10, 0);
    ai.update(world, 0, playerId);
    expect(enemyAi().state).toBe('windup');

    const playerControl = new PlayerControlSystem();
    void playerControl;
    const parry = resolveParry(
      world,
      playerId,
      { action: 'attack', pressedAtMs: 400 },
      400,
      { windowMs: 120, knockbackPx: 64, enemyStaggerMs: 600 },
      combat.activeAttacks,
    );
    expect(parry.parried).toBe(true);
    expect(enemyAi().state).toBe('stagger');

    ai.update(world, 900, playerId);
    expect(enemyAi().state).toBe('stagger');
    // stagger was set at 400 + 600 = 1000
    ai.update(world, 1000, playerId);
    expect(enemyAi().state).not.toBe('stagger');
    expect(enemyId).toBeGreaterThan(0);
  });

  it('dies when hp reaches zero and stops acting', () => {
    const { world, ai, enemyAi, mover, playerId, enemyId } = setup(0, 0, 10, 0);
    world.get<Health>(enemyId, 'health')!.hp = 0;
    ai.update(world, 0, playerId);
    expect(enemyAi().state).toBe('dead');
    expect(mover().velocityX).toBe(0);
    ai.update(world, 1000, playerId);
    expect(enemyAi().state).toBe('dead');
  });

  it('moves at the slowed speed while slowed (attack timing unchanged)', () => {
    const { world, ai, mover, playerId, enemyId, statuses } = setup(0, 0, 60, 0);
    statuses.apply(world, enemyId, 'slow', 0);
    ai.update(world, 0, playerId);
    expect(Math.hypot(mover().velocityX, mover().velocityY)).toBeCloseTo(40 * 0.2, 5);
  });

  it('does not chase a dead player', () => {
    const { world, ai, enemyAi, playerId } = setup(0, 0, 30, 0);
    const controlSystem = new PlayerControlSystem();
    controlSystem.kill(world, playerId);
    ai.update(world, 0, playerId);
    expect(enemyAi().state).not.toBe('chase');
  });
});
