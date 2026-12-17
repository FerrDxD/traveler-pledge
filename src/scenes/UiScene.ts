// Overlay UI generik: panel di atas dunia dengan dim, dunia tetap terlihat dan dibekukan.
import { Container, Graphics } from 'pixi.js';
import type { Scene } from '@/core/Scene';
import type { Services } from '@/core/Services';
import { drawDim } from '@/ui/primitives';

/** Panel adalah Container (view) dengan update opsional; boleh menangani tombol pause sendiri. */
export type UiPanel = Container & {
  update?(dtSec: number): void;
  /** kembalikan true bila panel menangani tombol pause sendiri (mis. kembali ke sub-menu) */
  onPause?(): boolean;
};

export interface UiSceneParams {
  panel: UiPanel;
  /** dipanggil saat tombol pause/Esc ditekan */
  onCloseRequest?: () => void;
  /** true: jangan tutup otomatis dengan Esc (mis. layar game over) */
  modal?: boolean;
}

export class UiScene implements Scene {
  readonly view = new Container();
  readonly blocksUpdate = true;
  readonly blocksRender = false;

  private dim = new Graphics();
  private panel: UiPanel | null = null;
  private onCloseRequest?: () => void;

  constructor(private game: Services) {
    drawDim(this.dim, 0.6);
    this.view.addChild(this.dim);
  }

  enter(params?: unknown): void {
    const p = params as UiSceneParams;
    this.panel = p.panel;
    this.onCloseRequest = p.onCloseRequest;
    this.view.addChild(p.panel);
  }

  exit(): void {
    if (this.panel) {
      if (this.panel.parent === this.view) this.view.removeChild(this.panel);
      this.panel.destroy({ children: true });
      this.panel = null;
    }
    this.view.removeChildren();
  }

  update(dtSec: number): void {
    if (this.game.input.wasPressed('pause') && !this.game.input.capturing) {
      if (this.panel?.onPause?.()) return;
      this.onCloseRequest?.();
      return;
    }
    this.panel?.update?.(dtSec);
  }
}
