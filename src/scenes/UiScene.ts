import { Container } from 'pixi.js';
import type { Scene } from '../core/Scene';
import type { Services } from '../core/Services';
import { createDimOverlay, createScreenBackground } from '../ui/primitives';

export interface UiSceneOptions {
  /** Opaque screens hide the world; overlays dim it instead. */
  opaque?: boolean;
  dimAlpha?: number;
}

/**
 * Shared base for token-styled screens. It owns the background, disposal, and
 * the optional `onCloseRequest` hook the scene manager owner uses to pop an
 * overlay. Game logic stays out of scenes; panels only read view models.
 */
export abstract class UiScene implements Scene {
  readonly view = new Container();
  readonly blocksUpdate = true;
  abstract readonly blocksRender: boolean;
  /** Wired by whoever pushes this scene; overlays use it to pop themselves. */
  onCloseRequest?: () => void;

  protected constructor(
    protected readonly services: Services,
    options: UiSceneOptions = {},
  ) {
    if (options.opaque === false) {
      this.view.addChild(createDimOverlay(options.dimAlpha));
    } else {
      this.view.addChild(createScreenBackground());
    }
  }

  enter(): void {}
  exit(): void {
    this.view.destroy({ children: true });
  }
  update(): void {}
  render(): void {}

  protected close(): void {
    this.onCloseRequest?.();
  }

  protected escapePressed(): boolean {
    return this.services.input?.wasPressed('pause') ?? false;
  }
}

/** Panels pushed above the world share the overlay contract. */
export type OverlayScene = UiScene;
