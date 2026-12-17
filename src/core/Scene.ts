// Antarmuka Scene dan SceneManager (tumpukan scene).
import type { Container } from 'pixi.js';

export interface Scene {
  readonly view: Container;
  /** true: scene di bawahnya tidak di-update (mis. menu jeda, dialog) */
  readonly blocksUpdate: boolean;
  /** true: scene di bawahnya tidak dirender (mis. menu utama) */
  readonly blocksRender: boolean;

  enter(params?: unknown): void | Promise<void>;
  exit(): void;
  pause?(): void;
  resume?(): void;
  update(dtSec: number): void;
  render?(alpha: number): void;
}

export class SceneManager {
  private stack: Scene[] = [];

  constructor(private root: Container) {}

  top(): Scene | undefined {
    return this.stack[this.stack.length - 1];
  }

  get depth(): number {
    return this.stack.length;
  }

  has(scene: Scene): boolean {
    return this.stack.includes(scene);
  }

  async push(scene: Scene, params?: unknown): Promise<void> {
    this.top()?.pause?.();
    this.stack.push(scene);
    this.root.addChild(scene.view);
    try {
      await scene.enter(params);
    } catch (e) {
      // pastikan scene yang gagal masuk tidak tertinggal di tumpukan
      const i = this.stack.indexOf(scene);
      if (i >= 0) this.stack.splice(i, 1);
      if (scene.view.parent === this.root) this.root.removeChild(scene.view);
      scene.exit();
      this.top()?.resume?.();
      throw e;
    }
  }

  pop(): void {
    const s = this.stack.pop();
    if (!s) return;
    try {
      s.exit();
    } finally {
      if (s.view.parent === this.root) this.root.removeChild(s.view);
      this.top()?.resume?.();
    }
  }

  async replace(scene: Scene, params?: unknown): Promise<void> {
    while (this.stack.length) this.pop();
    await this.push(scene, params);
  }

  update(dtSec: number): void {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const s = this.stack[i]!;
      s.update(dtSec);
      if (s.blocksUpdate) break;
    }
  }

  render(alpha: number): void {
    if (this.stack.length === 0) return;
    let start = this.stack.length - 1;
    while (start > 0 && !this.stack[start]!.blocksRender) start--;
    for (let i = start; i < this.stack.length; i++) this.stack[i]!.render?.(alpha);
  }
}
