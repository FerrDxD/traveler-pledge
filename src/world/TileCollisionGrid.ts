export interface CollisionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class TileCollisionGrid {
  readonly pixelWidth: number;
  readonly pixelHeight: number;

  constructor(
    readonly width: number,
    readonly height: number,
    readonly tileWidth: number,
    readonly tileHeight: number,
    private readonly data: readonly number[],
  ) {
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      !Number.isInteger(tileWidth) ||
      !Number.isInteger(tileHeight) ||
      width <= 0 ||
      height <= 0 ||
      tileWidth <= 0 ||
      tileHeight <= 0 ||
      data.length !== width * height
    ) {
      throw new Error('Collision grid dimensions or data are invalid');
    }
    this.pixelWidth = width * tileWidth;
    this.pixelHeight = height * tileHeight;
  }

  isSolidAtPixel(x: number, y: number): boolean {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return true;
    const tileX = Math.floor(x / this.tileWidth);
    const tileY = Math.floor(y / this.tileHeight);
    if (tileX < 0 || tileY < 0 || tileX >= this.width || tileY >= this.height) return true;
    return this.data[tileY * this.width + tileX] !== 0;
  }

  intersectsSolid(rect: CollisionRect): boolean {
    if (
      !Number.isFinite(rect.x) ||
      !Number.isFinite(rect.y) ||
      !Number.isFinite(rect.width) ||
      !Number.isFinite(rect.height) ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      return true;
    }
    const left = Math.floor(rect.x / this.tileWidth);
    const top = Math.floor(rect.y / this.tileHeight);
    const right = Math.ceil((rect.x + rect.width) / this.tileWidth) - 1;
    const bottom = Math.ceil((rect.y + rect.height) / this.tileHeight) - 1;
    for (let tileY = top; tileY <= bottom; tileY++) {
      for (let tileX = left; tileX <= right; tileX++) {
        if (tileX < 0 || tileY < 0 || tileX >= this.width || tileY >= this.height) return true;
        if (this.data[tileY * this.width + tileX] !== 0) return true;
      }
    }
    return false;
  }
}
