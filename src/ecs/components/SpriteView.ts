/** Presentation-owned sprite descriptor; contains no renderer-specific object. */
export interface SpriteView {
  readonly assetId: string;
  readonly width: number;
  readonly height: number;
  readonly footOffsetY: number;
}
