// Titik masuk: inisialisasi PixiJS, services, dan loop game.
import { Application, TextureSource } from 'pixi.js';
import { AssetLoader } from '@/assets/AssetLoader';
import { AudioManager } from '@/audio/AudioManager';
import { ContentValidationError, loadContent } from '@/content/ContentRepository';
import { EventBus } from '@/core/EventBus';
import { Game } from '@/core/Game';
import { GameClock } from '@/core/GameClock';
import { FlagStore } from '@/game/FlagStore';
import { InputManager, KeyboardInputAdapter } from '@/input/InputManager';
import { TouchInputAdapter } from '@/input/TouchInputAdapter';
import { KeyValueStore } from '@/save/KeyValueStore';
import { LocalSaveRepository } from '@/save/LocalSaveRepository';
import { SettingsStore } from '@/save/SettingsStore';
import { COLORS_CSS, INTERNAL_H, INTERNAL_W } from '@/ui/tokens';

TextureSource.defaultOptions.scaleMode = 'nearest';

function showFatal(message: string): void {
  const el = document.getElementById('boot-error');
  if (el) {
    el.textContent = message;
    el.style.display = 'flex';
  }
}

async function boot(): Promise<void> {
  const container = document.getElementById('game');
  if (!container) throw new Error('Elemen #game tidak ditemukan.');

  let content;
  try {
    content = loadContent();
  } catch (e) {
    const msg = e instanceof ContentValidationError ? e.message : e instanceof Error ? e.message : String(e);
    showFatal(`Data permainan tidak valid:\n${msg}`);
    throw e;
  }

  const app = new Application();
  await app.init({
    width: INTERNAL_W,
    height: INTERNAL_H,
    antialias: false,
    roundPixels: true,
    background: COLORS_CSS.canvas,
    preference: 'webgl',
    resolution: 1,
    autoDensity: false,
  });
  container.appendChild(app.canvas);

  // skala penuh: kanvas mengisi seluruh jendela tanpa letterbox, rasio 16:9 tetap
  const resize = (): void => {
    const scale = Math.min(window.innerWidth / INTERNAL_W, window.innerHeight / INTERNAL_H);
    app.canvas.style.width = `${INTERNAL_W * scale}px`;
    app.canvas.style.height = `${INTERNAL_H * scale}px`;
  };
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  window.visualViewport?.addEventListener('resize', resize);
  app.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const store = new KeyValueStore();
  const settings = new SettingsStore(store);
  await settings.load();

  const input = new InputManager(new KeyboardInputAdapter());
  input.setBindings(settings.value.bindings);
  // kontrol sentuh untuk perangkat mobile: overlay joystick, tombol aksi, dan item cepat
  const touch = new TouchInputAdapter(input);

  const audio = new AudioManager();
  audio.setMusicVolume(settings.value.musicVolume);
  audio.setSfxVolume(settings.value.sfxVolume);

  const assets = new AssetLoader();
  const save = new LocalSaveRepository(store);
  const bus = new EventBus();
  const clock = new GameClock();
  const flags = new FlagStore();

  const game = new Game({ app, bus, assets, audio, input, touch, content, save, settings, clock, flags });

  // audio baru mulai setelah interaksi pertama pengguna
  const unlock = (): void => {
    audio.unlock();
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  game.start();
}

boot().catch((e) => {
  console.error(e);
  if (!document.getElementById('boot-error')?.textContent) {
    showFatal(`Game gagal dimulai.\n${e instanceof Error ? e.message : String(e)}`);
  }
});
