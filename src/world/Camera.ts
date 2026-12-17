// Kamera mengikuti pemain dengan smoothing, dibatasi tepi peta.
import { clamp } from '@/utils/math';

export class Camera {
  x = 0;
  y = 0;
  readonly viewW: number;
  readonly viewH: number;
  private mapW = 0;
  private mapH = 0;
  private initialized = false;

  constructor(viewW = 480, viewH = 270) {
    this.viewW = viewW;
    this.viewH = viewH;
  }

  setMap(mapW: number, mapH: number): void {
    this.mapW = mapW;
    this.mapH = mapH;
    this.initialized = false;
  }

  private clampX(x: number): number {
    if (this.mapW <= this.viewW) return Math.round((this.mapW - this.viewW) / 2);
    return Math.round(clamp(x, 0, this.mapW - this.viewW));
  }
  private clampY(y: number): number {
    if (this.mapH <= this.viewH) return Math.round((this.mapH - this.viewH) / 2);
    return Math.round(clamp(y, 0, this.mapH - this.viewH));
  }

  /** @param snap true untuk langsung menempel (setelah pindah area). */
  follow(tx: number, ty: number, dtSec = 1 / 60, snap = false): void {
    const targetX = this.clampX(tx - this.viewW / 2);
    const targetY = this.clampY(ty - this.viewH / 2);
    if (snap || !this.initialized) {
      this.x = targetX;
      this.y = targetY;
      this.initialized = true;
      return;
    }
    const k = 1 - Math.exp(-dtSec * 9);
    this.x = Math.round(this.x + (targetX - this.x) * k);
    this.y = Math.round(this.y + (targetY - this.y) * k);
  }

  get pixelX(): number {
    return Math.round(this.x);
  }
  get pixelY(): number {
    return Math.round(this.y);
  }
}
