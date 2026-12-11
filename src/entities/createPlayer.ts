import type { EntityId } from '../ecs/Entity';
import type { Collider } from '../ecs/components/Collider';
import { createPlayerControlState } from '../ecs/components/PlayerControl';
import type { Mover } from '../ecs/components/Mover';
import type { Transform } from '../ecs/components/Transform';
import type { World } from '../ecs/World';

// Provisional movement/collider values; tune after the prototype is playable.
const PLAYER_SPEED = 72;
// Provisional starting values (ARCHITECT save example scale); equipment and
// level bonuses are not integrated yet, so atk/def stay base-only for now.
const PLAYER_MAX_HP = 70;
const PLAYER_MAX_STAMINA = 100;
export const PLAYER_BASE_ATK = 3;
export const PLAYER_BASE_DEF = 0;
const PLAYER_ATK = PLAYER_BASE_ATK;
const PLAYER_DEF = PLAYER_BASE_DEF;
const PLAYER_COLLIDER: Collider = {
  width: 10,
  height: 8,
  offsetX: 3,
  offsetY: 16,
  solid: true,
};

export function createPlayer(world: World, x: number, y: number): EntityId {
  const id = world.create(['player']);
  const transform: Transform = { x, y, facing: 'down' };
  const mover: Mover = { speed: PLAYER_SPEED, velocityX: 0, velocityY: 0 };
  world.add(id, 'transform', transform);
  world.add(id, 'mover', mover);
  world.add(id, 'collider', { ...PLAYER_COLLIDER });
  world.add(id, 'health', { hp: PLAYER_MAX_HP, maxHp: PLAYER_MAX_HP });
  world.add(id, 'stamina', { value: PLAYER_MAX_STAMINA, max: PLAYER_MAX_STAMINA });
  world.add(id, 'combatant', {
    atk: PLAYER_ATK,
    def: PLAYER_DEF,
    team: 'player' as const,
    invulnerableUntilMs: 0,
  });
  world.add(id, 'playerControl', createPlayerControlState());
  world.add(id, 'progression', { level: 1, xp: 0 });
  return id;
}
