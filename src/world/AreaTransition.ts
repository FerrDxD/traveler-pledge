import { Container, Graphics } from 'pixi.js';
import type { AreaTransitionAdapter } from './AreaManager';

/** Pixi fade overlay used by `AreaManager`; presentation-only, with no gameplay state. */
export class AreaFadeTransition implements AreaTransitionAdapter {
  private readonly overlay = new Graphics();
  private readonly requestFrame: ((callback: FrameRequestCallback) => number) | undefined;

  constructor(
    parent: Container,
    private readonly width = 480,
    private readonly height = 270,
    private readonly durationMs = 200,
  ) {
    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      !Number.isFinite(durationMs) ||
      width <= 0 ||
      height <= 0 ||
      durationMs < 0
    ) {
      throw new Error('AreaFadeTransition dimensions and duration must be finite and valid');
    }
    this.overlay.rect(0, 0, width, height).fill({ color: 0x000000, alpha: 1 });
    this.overlay.alpha = 0;
    this.overlay.visible = false;
    this.overlay.label = 'area-fade';
    this.requestFrame = globalThis.requestAnimationFrame?.bind(globalThis);
    parent.addChild(this.overlay);
  }

  fadeOut(): Promise<void> {
    return this.animateTo(1);
  }

  async fadeIn(): Promise<void> {
    await this.animateTo(0);
    this.overlay.visible = false;
  }

  destroy(): void {
    this.overlay.destroy();
  }

  /** Move the fade overlay above siblings added after it, such as a swapped-in area view. */
  bringToFront(): void {
    this.overlay.parent?.addChild(this.overlay);
  }

  private animateTo(targetAlpha: number): Promise<void> {
    this.overlay.visible = true;
    const startAlpha = this.overlay.alpha;
    if (this.durationMs === 0 || !this.requestFrame) {
      this.overlay.alpha = targetAlpha;
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      let startTimestamp: number | undefined;
      const step = (timestamp: number): void => {
        startTimestamp ??= timestamp;
        const progress = Math.min(1, (timestamp - startTimestamp) / this.durationMs);
        this.overlay.alpha = startAlpha + (targetAlpha - startAlpha) * progress;
        if (progress < 1) this.requestFrame?.(step);
        else resolve();
      };
      this.requestFrame?.(step);
    });
  }
}
