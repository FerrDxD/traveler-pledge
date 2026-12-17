// Token UI (M6). Warna dan ukuran dipakai bersama oleh HUD dan panel.
// Font keluarga masih placeholder (A-02); fallback monospace dipakai agar tidak butuh berkas font.
export const COLORS = {
  canvas: 0x0b0f0d,
  surface: 0x101a16,
  surfaceAlt: 0x16231d,
  fg: 0xe6f2ea,
  meta: 0x9cb5a6,
  onAccent: 0x101a16,
  onDanger: 0x101a16,
  accent: 0xf2c14e,
  accentDim: 0x8a6f2f,
  danger: 0xe2654f,
  border: 0x6b8577,
  borderMuted: 0x3a4a41,
  puppet: 0x101a16,
  world: 0x1d2d24,
  worldAlt: 0x2a4234,
  worldDeep: 0x141f19,
  stamina: 0x5fb8d6,
  hp: 0xe2654f,
  ok: 0x7ed47e,
} as const;

export const COLORS_CSS = {
  canvas: '#0B0F0D',
  surface: '#101A16',
  surfaceAlt: '#16231D',
  fg: '#E6F2EA',
  meta: '#9CB5A6',
  onAccent: '#101A16',
  onDanger: '#101A16',
  accent: '#F2C14E',
  danger: '#E2654F',
  border: '#6B8577',
  borderMuted: '#3A4A41',
} as const;

export const RADIUS = 0;
export const INTERNAL_W = 480;
export const INTERNAL_H = 270;
export const TILE = 16;

export const TYPO = {
  display: 16,
  body: 14,
  meta: 12,
  micro: 10,
} as const;

export const FONT_FAMILY = '"Press Start 2P", "VT323", "Courier New", monospace';

export const FONT = {
  display: { fontFamily: FONT_FAMILY, fontSize: TYPO.display, fontWeight: 'bold' as const, letterSpacing: 1 },
  body: { fontFamily: FONT_FAMILY, fontSize: TYPO.body, fontWeight: 'normal' as const },
  meta: { fontFamily: FONT_FAMILY, fontSize: TYPO.meta, fontWeight: 'normal' as const },
  micro: { fontFamily: FONT_FAMILY, fontSize: TYPO.micro, fontWeight: 'normal' as const },
} as const;

export const LAYOUT = {
  pad: 8,
  hpBarW: 92,
  hpBarH: 8,
  bagSlot: 36,
  hudMargin: 8,
} as const;
