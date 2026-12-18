// Game: menyusun services, loop fixed timestep, scene manager, dan transisi menu<->dunia.
import { Container, type Application, type Ticker } from 'pixi.js';
import type { AssetLoader } from '@/assets/AssetLoader';
import type { AudioManager } from '@/audio/AudioManager';
import type { ContentRepository } from '@/content/ContentRepository';
import type { FlagStore } from '@/game/FlagStore';
import type { InputManager } from '@/input/InputManager';
import type { TouchQuickSlots } from '@/input/TouchInputAdapter';
import type { SaveRepository } from '@/save/SaveRepository';
import type { SettingsStore } from '@/save/SettingsStore';
import type { EventBus } from './EventBus';
import type { GameClock } from './GameClock';
import { GameLoop } from './GameLoop';
import { SceneManager } from './Scene';
import type { Services } from './Services';
import { BootScene } from '@/scenes/BootScene';
import { MenuScene } from '@/scenes/MenuScene';
import { WorldScene } from '@/scenes/WorldScene';

export class Game implements Services {
  readonly app: Application;
  readonly scenes: SceneManager;
  readonly bus: EventBus;
  readonly assets: AssetLoader;
  readonly audio: AudioManager;
  readonly input: InputManager;
  readonly touch: TouchQuickSlots | null;
  readonly content: ContentRepository;
  readonly save: SaveRepository;
  readonly settings: SettingsStore;
  readonly clock: GameClock;
  readonly flags: FlagStore;

  private loop: GameLoop;
  private slot: number | null = null;
  private root: Container;

  constructor(deps: {
    app: Application;
    bus: EventBus;
    assets: AssetLoader;
    audio: AudioManager;
    input: InputManager;
    touch?: TouchQuickSlots | null;
    content: ContentRepository;
    save: SaveRepository;
    settings: SettingsStore;
    clock: GameClock;
    flags: FlagStore;
    appStageRoot?: Container;
  }) {
    this.app = deps.app;
    this.bus = deps.bus;
    this.assets = deps.assets;
    this.audio = deps.audio;
    this.input = deps.input;
    this.touch = deps.touch ?? null;
    this.content = deps.content;
    this.save = deps.save;
    this.settings = deps.settings;
    this.clock = deps.clock;
    this.flags = deps.flags;
    this.root = new Container();
    this.app.stage.addChild(this.root);
    this.scenes = new SceneManager(this.root);
    this.loop = new GameLoop(
      (dtSec) => {
        this.scenes.update(dtSec);
        // event tekan dibersihkan di akhir tiap langkah logika
        this.input.endFrame();
      },
      (alpha) => {
        this.scenes.render(alpha);
      },
    );
  }

  start(): void {
    const onTick = (ticker: Ticker): void => {
      this.loop.tick(ticker.deltaMS);
    };
    this.app.ticker.add(onTick);
    void this.scenes.replace(new BootScene(this)).catch((e) => {
      console.error('Boot gagal', e);
    });
  }

  activeSlot(): number | null {
    return this.slot;
  }

  async goMenu(): Promise<void> {
    this.slot = null;
    this.audio.stopMusic();
    this.freezeClear();
    await this.scenes.replace(new MenuScene(this));
  }

  private freezeClear(): void {
    this.loop.reset();
    this.input.clearAll();
  }

  async startNewGame(slot: number): Promise<void> {
    try {
      await this.save.delete(slot);
    } catch {
      // abaikan kegagalan hapus; write berikutnya akan menimpa
    }
    this.slot = slot;
    this.freezeClear();
    try {
      await this.scenes.replace(new WorldScene(this), { kind: 'new', slot });
    } catch (e) {
      this.slot = null;
      await this.scenes.replace(new MenuScene(this));
      throw e;
    }
  }

  async loadGame(slot: number): Promise<void> {
    const data = await this.save.read(slot);
    if (!data) throw new Error('Slot ini kosong.');
    this.slot = slot;
    this.freezeClear();
    try {
      await this.scenes.replace(new WorldScene(this), { kind: 'load', slot, data });
    } catch (e) {
      this.slot = null;
      await this.scenes.replace(new MenuScene(this));
      throw e;
    }
  }
}
