import type { Container } from 'pixi.js';
import type { Scene } from './Scene';

type Transition = () => Promise<void>;

export class SceneManager {
  private readonly stack: Scene[] = [];
  private readonly pendingTransitions: Transition[] = [];
  private updating = false;
  private transitionChain: Promise<void> = Promise.resolve();

  constructor(private readonly root: Container) {}

  get size(): number {
    return this.stack.length;
  }

  top(): Scene | undefined {
    return this.stack.at(-1);
  }

  push(scene: Scene, params?: unknown): Promise<void> {
    return this.schedule(async () => {
      const previous = this.top();
      previous?.pause?.();
      this.stack.push(scene);
      this.root.addChild(scene.view);
      try {
        await scene.enter(params);
      } catch (error) {
        this.stack.pop();
        this.root.removeChild(scene.view);
        previous?.resume?.();
        throw error;
      }
    });
  }

  pop(): Promise<void> {
    return this.schedule(async () => {
      const scene = this.stack.pop();
      if (!scene) return;
      scene.exit();
      this.root.removeChild(scene.view);
      this.top()?.resume?.();
    });
  }

  replace(scene: Scene, params?: unknown): Promise<void> {
    return this.schedule(async () => {
      const previousStack = [...this.stack];
      const exited: Scene[] = [];
      try {
        while (this.stack.length > 0) {
          const current = this.stack.pop();
          if (!current) continue;
          current.exit();
          this.root.removeChild(current.view);
          exited.push(current);
        }
        this.stack.push(scene);
        this.root.addChild(scene.view);
        await scene.enter(params);
      } catch (error) {
        this.root.removeChild(scene.view);
        this.stack.splice(0, this.stack.length, ...previousStack);
        for (const previous of previousStack) {
          if (!this.root.children.includes(previous.view)) this.root.addChild(previous.view);
        }
        if (exited.length > 0) previousStack.at(-1)?.resume?.();
        throw error;
      }
    });
  }

  update(dtSec: number): void {
    this.updating = true;
    try {
      for (let i = this.stack.length - 1; i >= 0; i--) {
        const scene = this.stack[i];
        if (!scene) continue;
        scene.update(dtSec);
        if (scene.blocksUpdate) break;
      }
    } finally {
      this.updating = false;
      this.drainTransitions();
    }
  }

  render(alpha: number): void {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const scene = this.stack[i];
      scene?.render?.(alpha);
      if (scene?.blocksRender) break;
    }
  }

  async flushTransitions(): Promise<void> {
    await this.transitionChain;
  }

  private schedule(transition: Transition): Promise<void> {
    if (this.updating) {
      return new Promise<void>((resolve, reject) => {
        this.pendingTransitions.push(async () => {
          try {
            await transition();
            resolve();
          } catch (error) {
            reject(error);
          }
        });
      });
    }
    this.enqueue(transition);
    return this.transitionChain;
  }

  private enqueue(transition: Transition): void {
    this.pendingTransitions.push(transition);
    if (!this.updating) this.drainTransitions();
  }

  private drainTransitions(): void {
    if (this.updating || this.pendingTransitions.length === 0) return;
    const transitions = this.pendingTransitions.splice(0);
    this.transitionChain = this.transitionChain.then(async () => {
      for (const transition of transitions) await transition();
    });
    void this.transitionChain.catch(() => {});
  }
}
