import type { Container } from 'pixi.js';

export interface Scene {
  readonly view: Container;
  readonly blocksUpdate: boolean;
  readonly blocksRender: boolean;
  enter(params?: unknown): void | Promise<void>;
  exit(): void;
  pause?(): void;
  resume?(): void;
  update(dtSec: number): void;
  render?(alpha: number): void;
}
