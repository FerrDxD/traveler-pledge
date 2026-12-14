import type { AudioManager } from '../audio/AudioManager';
import type { SaveService } from '../save/SaveService';
import type { EventBus } from './EventBus';
import type { GameClock } from './GameClock';
import type { GameEvents } from './Events';
import type { InputBuffer } from '../input/InputBuffer';
import type { InputManager } from '../input/InputManager';
import type { SettingsStore } from '../save/SettingsStore';

export interface Services {
  readonly bus: EventBus<GameEvents>;
  readonly clock: GameClock;
  readonly input?: InputManager;
  readonly inputBuffer?: InputBuffer;
  /** Player preferences, persisted under `atp:settings` (never in a save slot). */
  readonly settings?: SettingsStore;
  /** Audio context owner; unlock on the first user gesture before playback. */
  readonly audio?: AudioManager;
  /** Save/load flows; absent until M7 wiring is complete. */
  readonly saves?: SaveService;
}
