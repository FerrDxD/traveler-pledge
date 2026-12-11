import { Application, TextureSource } from 'pixi.js';
import { EventBus } from './core/EventBus';
import type { GameEvents } from './core/Events';
import { Game } from './core/Game';
import { GameClock } from './core/GameClock';
import { InputManager } from './input/InputManager';
import { InputBuffer } from './input/InputBuffer';
import { KeyboardInputAdapter } from './input/KeyboardInputAdapter';
import { AssetLoader, pixiAssetBackend } from './assets/AssetLoader';
import { assetManifest, validateAssetManifest } from './assets/manifest';
import { loadContent } from './content/loadContent';
import { BootScene } from './scenes/BootScene';
import { DialogScene } from './scenes/DialogScene';
import { MenuScene } from './scenes/MenuScene';
import { PauseScene } from './scenes/PauseScene';
import { WorldScene } from './scenes/WorldScene';
import './style.css';

const INTERNAL_WIDTH = 480;
const INTERNAL_HEIGHT = 270;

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
    background: '#101018',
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

  const input = new InputManager();
  const inputBuffer = new InputBuffer();
  const services = {
    bus: new EventBus<GameEvents>(),
    clock: new GameClock({ startTimeMs: 0, dayLengthMs: 24 * 60 * 60 * 1000 }),
    input,
    inputBuffer,
  };
  const game = new Game(app.stage, services, (simTimeMs) => keyboard.applyQueuedEvents(simTimeMs));
  const makeMenu = (): MenuScene =>
    new MenuScene(services, () => {
      void game.sceneManager.replace(makeWorld());
    });
  const makeWorld = (): WorldScene =>
    new WorldScene(
      services,
      () => void game.sceneManager.push(makePause()),
      () => void game.sceneManager.push(makeDialog()),
      () => void game.sceneManager.replace(makeMenu()),
    );
  const makePause = (): PauseScene => new PauseScene(services, () => void game.sceneManager.pop());
  const makeDialog = (): DialogScene =>
    new DialogScene(services, () => void game.sceneManager.pop());

  const keyboard = new KeyboardInputAdapter(window, input, inputBuffer, () => gameTime());
  const gameTime = (): number => game?.services.clock.elapsedMs ?? 0;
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
    await game.sceneManager.replace(makeMenu());
  });

  app.ticker.add((ticker) => game.tick(ticker.deltaMS));
  await game.start(boot);

  // Development-only navigation: E starts/opens dialog; Escape pauses/resumes; I returns to menu.
}

void startGame().catch((error: unknown) => {
  console.error('Failed to initialize A Traveler Pledge.', error);
});
