import { describe, expect, it } from 'vitest';
import { TELEGRAPH_COLORS, TELEGRAPH_OUTLINE_COLORS } from '../../src/ui/CombatFeedbackView';
import { PLACEHOLDER_TILE_PALETTE } from '../../src/world/TileChunkView';

function relativeLuminance(color: number): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const r = channel((color >> 16) & 0xff);
  const g = channel((color >> 8) & 0xff);
  const b = channel(color & 0xff);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: number, b: number): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

describe('telegraph readability on placeholder grounds', () => {
  it('keeps both outline colours at WCAG contrast >= 3:1 against every placeholder ground/decor colour', () => {
    for (const ground of PLACEHOLDER_TILE_PALETTE) {
      expect(
        contrastRatio(TELEGRAPH_OUTLINE_COLORS.inner, ground),
        `white outline vs ${ground.toString(16)}`,
      ).toBeGreaterThanOrEqual(3);
      expect(
        contrastRatio(TELEGRAPH_OUTLINE_COLORS.outer, ground),
        `black outline vs ${ground.toString(16)}`,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps fill colours distinguishable from every placeholder ground (ratio >= 1.25 plus outline/pulse)', () => {
    for (const fill of Object.values(TELEGRAPH_COLORS)) {
      for (const ground of PLACEHOLDER_TILE_PALETTE) {
        expect(
          contrastRatio(fill, ground),
          `fill ${fill.toString(16)} vs ${ground.toString(16)}`,
        ).toBeGreaterThanOrEqual(1.25);
      }
    }
  });

  it('uses distinct enemy and player fill colours (telegraphs are never colour-only)', () => {
    expect(TELEGRAPH_COLORS.enemy).not.toBe(TELEGRAPH_COLORS.player);
  });
});
