/**
 * UI design tokens taken from the WP-02 FigCraft build (`design-wp02/gen.py`).
 *
 * The palette below is the UI-only palette the mock uses. Biome/world palettes
 * are still provisional per `docs/DESIGN.md`; do not reuse these values as a
 * final world palette.
 *
 * Fonts: the mock names "Press Start 2P" (display) and "VT323" (body), but
 * neither font is bundled and their licences are still unverified (A-02).
 * The families are listed first so a locally installed copy is used, with a
 * monospace fallback so the game always renders. Do not claim a font licence
 * until it is checked and credited in CREDITS.md.
 */
export const colors = {
  canvas: 0x0b0f0d,
  surface: 0x101a16,
  fg: 0xe6f2ea,
  metadata: 0x9cb5a6,
  onAccent: 0x101a16,
  onDanger: 0x101a16,
  accent: 0xf2c14e,
  danger: 0xe2654f,
  borderMuted: 0x6b8577,
  world: 0x1d2d24,
  worldAlt: 0x2a4234,
  worldDeep: 0x141f19,
} as const;

export const fonts = {
  display: '"Press Start 2P", monospace',
  body: '"VT323", monospace',
} as const;

export const fontSizes = {
  display: 16,
  body: 14,
  meta: 12,
  micro: 10,
} as const;

export const spacing = 4;
export const viewport = { width: 480, height: 270 } as const;

/** Shared row heights from the mock, kept in one place so panels line up. */
export const metrics = {
  buttonHeight: 24,
  barHeight: 24,
  barTrackWidth: 120,
  barTrackHeight: 8,
  bagSlot: 36,
  bagSlotPanel: 40,
  dodgeWidth: 140,
  clockWidth: 168,
  bossWidth: 248,
  toastWidth: 260,
  toastHeight: 36,
  promptHeight: 24,
} as const;
