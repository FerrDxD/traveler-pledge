import { Application, TextureSource } from 'pixi.js';
import { AudioManager } from './audio/AudioManager';
import { EventBus } from './core/EventBus';
import type { GameEvents } from './core/Events';
import { Game } from './core/Game';
import { GameClock } from './core/GameClock';
import { BUILD_STAMP } from './core/BuildStamp';
import { InputManager } from './input/InputManager';
import { InputBuffer } from './input/InputBuffer';
import { KeyboardInputAdapter } from './input/KeyboardInputAdapter';
import { AssetLoader, pixiAssetBackend } from './assets/AssetLoader';
import { assetManifest, validateAssetManifest } from './assets/manifest';
import { loadContent } from './content/loadContent';
import {
  SettingsStore,
  createBrowserSettingsStorage,
} from './save/SettingsStore';
import { resolveSaveStorage } from './save/KeyValueStore';
import { LocalSaveRepository } from './save/LocalSaveRepository';
import { SaveService } from './save/SaveService';
import { buildSaveData } from './save/saveState';
import type { SaveSummary } from './save/SaveRepository';
import { SaveSlotsScene } from './scenes/SaveSlotsScene';
import { BootScene } from './scenes/BootScene';
import { InventoryScene } from './scenes/InventoryScene';
import { MenuScene } from './scenes/MenuScene';
import { PauseScene } from './scenes/PauseScene';
import { QuestLogScene } from './scenes/QuestLogScene';
import { SettingsScene, type FullscreenController } from './scenes/SettingsScene';
import type { OverlayScene } from './scenes/UiScene';
import type { WorldSceneOptions } from './scenes/WorldScene';
import { fetchAreaMap } from './scenes/WorldScene';
import { WorldScene } from './scenes/WorldScene';
import './style.css';

const INTERNAL_WIDTH = 480;
const INTERNAL_HEIGHT = 270;
const DAY_LENGTH_MS = 24 * 60 * 60 * 1000;

async function startGame(): Promise<void> {
  const mount = document.querySelector<HTMLElement>('#game');

  if (!mount) {
    throw new Error('Game mount element #game was not found.');
  }

  TextureSource.defaultOptions.scaleMode = 'nearest';

  const app = new Application();
  await app.init({
    width: INTERNAL_WIDTH,
    height: INTERNAL_HEIGHT,
    antialias: false,
    roundPixels: true,
    background: '#0B0F0D',
    preference: 'webgl',
  });

  const resizeCanvas = (): void => {
    const fitScale = Math.min(
      window.innerWidth / INTERNAL_WIDTH,
      window.innerHeight / INTERNAL_HEIGHT,
    );
    const scale = fitScale >= 1 ? Math.floor(fitScale) : fitScale;

    app.canvas.style.width = `${INTERNAL_WIDTH * scale}px`;
    app.canvas.style.height = `${INTERNAL_HEIGHT * scale}px`;
  };

  mount.appendChild(app.canvas);
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Settings are loaded before input so a remapped control set is live from
  // the first frame; they live under `atp:settings`, apart from save slots.
  const settings = new SettingsStore(createBrowserSettingsStorage());
  const audio = new AudioManager();
  audio.setMusicVolume(settings.get().musicVolume);
  audio.setSfxVolume(settings.get().sfxVolume);

  // One event bus for services, save flows, and the world.
  const bus = new EventBus<GameEvents>();

  // Save/load: local repository through the single `SaveService` door.
  const { store: saveStore, kind: saveStorageKind } = resolveSaveStorage();
  if (saveStorageKind === 'memory') {
    console.warn('Browser storage unavailable; saves will not persist this session.');
  }
  const saves = new SaveService({
    repository: new LocalSaveRepository(saveStore),
    bus,
  });

  const input = new InputManager(settings.get().bindings);
  const inputBuffer = new InputBuffer();
  const services = {
    bus,
    clock: new GameClock({ startTimeMs: 21 * 60 * 60 * 1000, dayLengthMs: DAY_LENGTH_MS }),
    input,
    inputBuffer,
    settings,
    audio,
    saves,
  };
  const game = new Game(app.stage, services, (simTimeMs) => keyboard.applyQueuedEvents(simTimeMs));
  const keyboard = new KeyboardInputAdapter(window, input, inputBuffer, () => gameTime());
  const gameTime = (): number => game?.services.clock.elapsedMs ?? 0;

  // Audio may only start after a real user gesture (browser autoplay policy).
  const unlockAudio = (): void => {
    audio.unlock();
    window.removeEventListener('pointerdown', unlockAudio);
    window.removeEventListener('keydown', unlockAudio);
  };
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', unlockAudio);

  const fullscreen: FullscreenController = {
    isActive: () => document.fullscreenElement != null,
    toggle: () => {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      } else {
        void document.documentElement.requestFullscreen?.().catch(() => undefined);
      }
    },
  };

  const pushOverlay = (scene: OverlayScene): void => {
    scene.onCloseRequest = () => void game.sceneManager.pop();
    void game.sceneManager.push(scene);
  };

  const makeInventory = (world: WorldScene): InventoryScene =>
    new InventoryScene(services, {
      bag: world.bag,
      equipment: world.equipment,
      content: world.content,
    });

  const makeSettings = (): SettingsScene =>
    new SettingsScene(services, { keyCapture: keyboard, fullscreen });

  /** Most recent save, so the menu can offer (or withhold) "Lanjutkan". */
  const latestSave = async (): Promise<SaveSummary | null> => {
    const slots = await saves.list();
    return slots
      .filter((summary): summary is SaveSummary => summary !== null)
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0] ?? null;
  };

  const makeMenu = (latest: SaveSummary | null = null): MenuScene =>
    new MenuScene(services, {
      startWorld: () => void game.sceneManager.replace(makeWorld()),
      continueWorld: latest === null ? undefined : () => void continueFrom(latest),
      openSettings: () => pushOverlay(makeSettings()),
      latestSave: latest,
    });

  /** Loads a save into a fresh world (M7.7: transient state is reset there). */
  const continueFrom = (summary: SaveSummary): void => {
    void saves.load(summary.slot).then((data) => {
      if (!data) return;
      void game.sceneManager.replace(makeWorld({ restoreFrom: data }));
    });
  };

  const makePause = (world: WorldScene): PauseScene =>
    new PauseScene(services, () => void game.sceneManager.pop(), {
      onBag: () => pushOverlay(makeInventory(world)),
      onQuestLog: () =>
        pushOverlay(new QuestLogScene(services, { questLog: world.questLog, content: world.content })),
      onSettings: () => pushOverlay(makeSettings()),
      onSaveLoad: () => {
        const panel = new SaveSlotsScene(services, {
          save: saves,
          buildSave: () =>
            buildSaveData(world.snapshot(), {
              savedAt: new Date().toISOString(),
              build: BUILD_STAMP,
            }),
          autosaveSlot: world.autosaveSlot,
          onSlotUsed: (slot) => world.useAutosaveSlot(slot),
        });
        panel.onCloseRequest = () => void game.sceneManager.pop();
        void game.sceneManager.push(panel);
      },
      saveLoadEnabled: true,
      onExitToMenu: () => void game.sceneManager.replace(makeMenu()),
    });

  const makeWorld = (options: WorldSceneOptions = {}): WorldScene => {
    const world: WorldScene = new WorldScene(
      services,
      () => {
        const pause = makePause(world);
        pause.onCloseRequest = () => void game.sceneManager.pop();
        void game.sceneManager.push(pause);
      },
      pushOverlay,
      () => void game.sceneManager.replace(makeMenu()),
      fetchAreaMap,
      options,
    );
    return world;
  };

  const boot = new BootScene(services, async () => {
    try {
      const content = loadContent();
      validateAssetManifest(assetManifest, content.areas());
      const assetLoader = new AssetLoader(
        pixiAssetBackend,
        assetManifest,
        content.areas().map((area) => area.id),
      );
      await assetLoader.initialize();
    } catch (error) {
      console.error('Startup content/assets validation failed.', error);
      const diagnostic = error instanceof Error ? error.message : String(error);
      throw new Error(`Konten atau aset game gagal dimuat: ${diagnostic}`, { cause: error });
    }
    await game.sceneManager.replace(makeMenu(await latestSave()));
  });

  app.ticker.add((ticker) => game.tick(ticker.deltaMS));
  await game.start(boot);
  // Navigation lives in the UI: pause menu opens bag/quest log/settings, bag
  // opens the inventory, and interact opens dialog/notes. Keyboard bindings
  // are remappable from the settings panel.
}

void startGame().catch((error: unknown) => {
  console.error('Failed to initialize A Traveler Pledge.', error);
});
