export interface CameraPosition {
  x: number;
  y: number;
}

export class Camera {
  readonly position: CameraPosition = { x: 0, y: 0 };
  private cameraX = 0;
  private cameraY = 0;

  constructor(
    readonly mapWidth: number,
    readonly mapHeight: number,
    readonly viewportWidth: number,
    readonly viewportHeight: number,
    private readonly smoothingRate = 0,
  ) {
    if (
      ![mapWidth, mapHeight, viewportWidth, viewportHeight, smoothingRate].every(Number.isFinite) ||
      mapWidth <= 0 ||
      mapHeight <= 0 ||
      viewportWidth <= 0 ||
      viewportHeight <= 0 ||
      smoothingRate < 0
    ) {
      throw new Error('Camera dimensions and smoothing rate must be finite and valid');
    }
  }

  follow(targetX: number, targetY: number, dtSec = 1): CameraPosition {
    if (!Number.isFinite(targetX) || !Number.isFinite(targetY)) return this.position;
    if (!Number.isFinite(dtSec) || dtSec < 0) return this.position;

    const target = {
      x: this.clampTarget(targetX, this.mapWidth, this.viewportWidth),
      y: this.clampTarget(targetY, this.mapHeight, this.viewportHeight),
    };
    const alpha = this.smoothingRate === 0 ? 1 : 1 - Math.exp(-this.smoothingRate * dtSec);
    this.cameraX += (target.x - this.cameraX) * alpha;
    this.cameraY += (target.y - this.cameraY) * alpha;
    this.position.x = Math.round(this.cameraX);
    this.position.y = Math.round(this.cameraY);
    return this.position;
  }

  private clampTarget(target: number, mapSize: number, viewportSize: number): number {
    if (mapSize <= viewportSize) return Math.round((mapSize - viewportSize) / 2);
    return Math.round(Math.max(0, Math.min(mapSize - viewportSize, target - viewportSize / 2)));
  }
}
