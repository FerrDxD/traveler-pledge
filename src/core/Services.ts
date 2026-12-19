// Registry layanan yang diteruskan ke scene lewat konstruktor (tanpa singleton global).
import type { Application } from 'pixi.js';
import type { AssetLoader } from '@/assets/AssetLoader';
import type { AudioManager } from '@/audio/AudioManager';
import type { ContentRepository } from '@/content/ContentRepository';
import type { FlagStore } from '@/game/FlagStore';
import type { InputManager } from '@/input/InputManager';
import type { TouchOverlay } from '@/input/TouchInputAdapter';
import type { SaveRepository } from '@/save/SaveRepository';
import type { SettingsStore } from '@/save/SettingsStore';
import type { EventBus } from './EventBus';
import type { GameClock } from './GameClock';
import type { SceneManager } from './Scene';

export interface Services {
  app: Application;
  scenes: SceneManager;
  bus: EventBus;
  assets: AssetLoader;
  audio: AudioManager;
  input: InputManager;
  /** overlay sentuh (bila ada) untuk jumlah item cepat dan tombol serang */
  touch?: TouchOverlay | null;
  content: ContentRepository;
  save: SaveRepository;
  settings: SettingsStore;
  clock: GameClock;
  flags: FlagStore;
  /** slot save aktif (0..2) atau null */
  activeSlot(): number | null;
  goMenu(): Promise<void>;
  startNewGame(slot: number): Promise<void>;
  loadGame(slot: number): Promise<void>;
}
