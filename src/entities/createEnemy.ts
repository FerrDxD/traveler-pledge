import type { EnemyDef } from '../content/schema';
import type { EntityId } from '../ecs/Entity';
import { createEnemyAiState } from '../ecs/components/EnemyAi';
import type { World } from '../ecs/World';

const ENEMY_COLLIDER = { width: 10, height: 8, offsetX: 3, offsetY: 16, solid: true };

/**
 * Create an enemy entity from content data. SpriteView is added by the
 * presentation layer (same pattern as createPlayer). All MVP content enemies
 * are hostile demons-side combatants for now.
 */
export function createEnemy(world: World, def: EnemyDef, x: number, y: number): EntityId {
  const id = world.create(['enemy']);
  world.add(id, 'transform', { x, y, facing: 'down' });
  world.add(id, 'mover', { speed: def.speed, velocityX: 0, velocityY: 0 });
  world.add(id, 'collider', { ...ENEMY_COLLIDER });
  world.add(id, 'health', { hp: def.hp, maxHp: def.hp });
  world.add(id, 'combatant', {
    atk: def.atk,
    def: def.def,
    team: 'demon' as const,
    invulnerableUntilMs: 0,
  });
  const ai = createEnemyAiState(x, y);
  ai.defId = def.id;
  ai.patrolPointIndex = 1; // start by walking to the first offset point, not the home point itself
  world.add(id, 'enemyAi', ai);
  return id;
}
