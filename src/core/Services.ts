import type { EventBus } from './EventBus';
import type { GameClock } from './GameClock';
import type { GameEvents } from './Events';

export interface Services {
  readonly bus: EventBus<GameEvents>;
  readonly clock: GameClock;
}
