import { Application, TextureSource } from 'pixi.js';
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
}

void startGame().catch((error: unknown) => {
  console.error('Failed to initialize A Traveler Pledge.', error);
});
