// Registry ikon SVG murni (string, tanpa Pixi/DOM) untuk tombol skill, serang, dan interaksi.
// Warna ditulis eksplisit sebagai hex token UI — SVG yang dirasterisasi lewat `Image`
// tidak mewarisi CSS, jadi `currentColor`/var() tidak boleh dipakai di sini.
import { COLORS } from './tokens';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

export type SkillId =
  | 'skill_acid_gut'
  | 'skill_iron_stand'
  | 'skill_echo_slash'
  | 'skill_shadow_step'
  | 'skill_war_cry';

export type IconName = SkillId | 'sword' | 'chat';

/** Nama ikon yang dikenal registry (5 skill + sword + chat) — dipakai untuk validasi konten. */
export const SKILL_ICON_NAMES: readonly IconName[] = [
  'skill_acid_gut',
  'skill_iron_stand',
  'skill_echo_slash',
  'skill_shadow_step',
  'skill_war_cry',
  'sword',
  'chat',
];

const META = hex(COLORS.meta);

/** Warna utama tiap skill, memetakan ke hex token UI. */
export const SKILL_COLORS: Record<SkillId, string> = {
  skill_acid_gut: hex(COLORS.ok),
  skill_iron_stand: hex(COLORS.accent),
  skill_echo_slash: hex(COLORS.stamina),
  skill_shadow_step: hex(COLORS.fg),
  skill_war_cry: hex(COLORS.danger),
};

const svgHead = (size: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none">`;

const svgTail = '</svg>';

/** Glyph duotone di grid 24: lapis utama + aksen meta, area aman ±2–22. */
function glyph(name: IconName): string {
  const main = name === 'sword' || name === 'chat' ? hex(COLORS.fg) : SKILL_COLORS[name as SkillId];
  switch (name) {
    case 'skill_acid_gut': {
      // tiga tetes asam + genangan di dasar
      return (
        `<ellipse cx="12" cy="19.5" rx="8" ry="2.5" fill="${main}" opacity="0.35"/>` +
        `<path d="M8 5c1.8 2.4 2.6 3.9 2.6 5.4A2.6 2.6 0 0 1 5.4 10.4C5.4 8.9 6.2 7.4 8 5Z" fill="${main}"/>` +
        `<path d="M14 3c2 2.8 3 4.7 3 6.5a3 3 0 0 1-6 0C11 7.7 12 5.8 14 3Z" fill="${main}"/>` +
        `<path d="M18.5 8c1.4 1.9 2 3.3 2 4.5a2 2 0 0 1-4 0c0-1.2.6-2.6 2-4.5Z" fill="${META}"/>`
      );
    }
    case 'skill_iron_stand': {
      // perisai + tanda benturan/retak
      return (
        `<path d="M12 3 20 6v6c0 5-3.4 8.4-8 9.5C7.4 20.4 4 17 4 12V6l8-3Z" fill="${main}" opacity="0.9"/>` +
        `<path d="M12 3 20 6v6c0 5-3.4 8.4-8 9.5C7.4 20.4 4 17 4 12V6l8-3Z" stroke="${META}" stroke-width="1.4" fill="none"/>` +
        `<path d="m13.5 8-2.5 4h3l-2.5 4.5" stroke="${META}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`
      );
    }
    case 'skill_echo_slash': {
      // tiga lengkung tebasan paralel
      return (
        `<path d="M5 17c3-6 7-10 13-12" stroke="${main}" stroke-width="2.4" stroke-linecap="round"/>` +
        `<path d="M9 19c3-5.5 6.5-9 11-10.5" stroke="${main}" stroke-width="1.8" stroke-linecap="round" opacity="0.65"/>` +
        `<path d="M13 20.5c2.6-4.4 5.4-7.2 8.4-8.5" stroke="${META}" stroke-width="1.4" stroke-linecap="round"/>`
      );
    }
    case 'skill_shadow_step': {
      // siluet/bayangan + dua garis langkah
      return (
        `<circle cx="10.5" cy="8" r="2.8" fill="${main}"/>` +
        `<path d="M6 15.5c1.8-2.6 4-3.8 6.6-3.6 2.7.2 4.6 1.6 5.8 4.2" stroke="${main}" stroke-width="2.6" stroke-linecap="round" fill="none"/>` +
        `<path d="m5.5 18.5 3-1.5M10.5 20l3-1.5" stroke="${META}" stroke-width="1.8" stroke-linecap="round"/>` +
        `<path d="M14.5 16.5h5M16.5 19h3.5" stroke="${META}" stroke-width="1.4" stroke-linecap="round" opacity="0.7"/>`
      );
    }
    case 'skill_war_cry': {
      // mulut/seruan + tiga lengkung gelombang
      return (
        `<path d="M4.5 10.5c2-2.4 4.6-3.6 7-3.4v9.8c-2.4.2-5-1-7-3.4l1-3Z" fill="${main}"/>` +
        `<path d="M4.5 10.5l1-3" stroke="${META}" stroke-width="1.4" stroke-linecap="round"/>` +
        `<path d="M15 9.5c1.2 1.6 1.2 3.4 0 5" stroke="${main}" stroke-width="1.8" stroke-linecap="round"/>` +
        `<path d="M17.5 7.5c2 2.6 2 6.4 0 9" stroke="${META}" stroke-width="1.6" stroke-linecap="round"/>` +
        `<path d="M20 5.5c2.8 3.4 2.8 9.6 0 13" stroke="${main}" stroke-width="1.4" stroke-linecap="round" opacity="0.6"/>`
      );
    }
    case 'sword': {
      // bilah diagonal + guard
      return (
        `<path d="M5 19 15.5 4.5c.9-1.2 2.4-.9 2.6.5l.2 1.4L9.5 17 7 19.5 5 19Z" fill="${main}"/>` +
        `<path d="m8 15.5 4.5 4.5" stroke="${main}" stroke-width="1.8" stroke-linecap="round"/>` +
        `<path d="M6 17.5 8.5 20M4.5 16l2 2" stroke="${META}" stroke-width="1.6" stroke-linecap="round"/>`
      );
    }
    case 'chat': {
      // balon bicara + tiga titik
      return (
        `<path d="M4 5h13.5A2.5 2.5 0 0 1 20 7.5v6a2.5 2.5 0 0 1-2.5 2.5H8l-4 3.5V7.5A2.5 2.5 0 0 1 4 5Z" fill="${main}"/>` +
        `<circle cx="8.5" cy="10.5" r="1.1" fill="${META}"/>` +
        `<circle cx="12.5" cy="10.5" r="1.1" fill="${META}"/>` +
        `<circle cx="16.5" cy="10.5" r="1.1" fill="${META}"/>`
      );
    }
    default:
      throw new Error(`Ikon tidak dikenal: ${String(name)}`);
  }
}

/**
 * Markup SVG inline untuk sebuah ikon. Warna eksplisit (aman saat raster ke `Image`).
 * `size` adalah lebar/tinggi dalam piksel; viewBox tetap 24.
 */
export function iconSvg(name: IconName, opts?: { size?: number }): string {
  const size = opts?.size ?? 24;
  return `${svgHead(size)}${glyph(name)}${svgTail}`;
}
