import type { EventBus } from './EventBus';
import type { GameClock } from './GameClock';
import type { GameEvents } from './Events';
import type { InputManager } from '../input/InputManager';

export interface Services {
  readonly bus: EventBus<GameEvents>;
  readonly clock: GameClock;
  readonly input?: InputManager;
}
