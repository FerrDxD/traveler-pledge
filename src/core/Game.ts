import type { Container } from 'pixi.js';
import { GameLoop } from './GameLoop';
import type { Scene } from './Scene';
import { SceneManager } from './SceneManager';
import type { Services } from './Services';

export class Game {
  readonly sceneManager: SceneManager;
  readonly services: Services;
  private readonly loop: GameLoop;
  private destroyed = false;

  constructor(
    root: Container,
    services: Services,
    private readonly beforeFixedUpdate: (simTimeMs: number) => void = () => {},
  ) {
    this.services = services;
    this.sceneManager = new SceneManager(root);
    this.loop = new GameLoop(
      (dtSec, simTimeMs) => {
        this.beforeFixedUpdate(simTimeMs);
        this.services.clock.advance(dtSec * 1000);
        this.sceneManager.update(dtSec);
        this.services.input?.endFrame();
      },
      (alpha) => this.sceneManager.render(alpha),
    );
  }

  start(initialScene: Scene): Promise<void> {
    if (this.destroyed) return Promise.reject(new Error('Cannot start a destroyed game.'));
    if (this.sceneManager.size > 0) return Promise.reject(new Error('Game has already started.'));
    return this.sceneManager.push(initialScene);
  }

  tick(deltaMs: number): void {
    if (!this.destroyed) this.loop.tick(deltaMs);
  }

  async destroy(): Promise<void> {
    if (this.destroyed) return;
    this.destroyed = true;
    while (this.sceneManager.size > 0) await this.sceneManager.pop();
  }
}
