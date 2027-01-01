// Generator aset piksel dan audio untuk A Traveler Pledge.
// Jalankan: bun run scripts/gen-assets.ts
import { Canvas, h, shade, withAlpha, savePng, writeText, saveWav, type RGBA } from './lib';

const OUT = 'public/assets';

// ---------- util acak deterministik ----------
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- palet karakter ----------
const OUTLINE = h('#1b1420');
const SKIN = h('#e9b98a');
const SKIN_D = h('#c99568');
const HAIR = h('#6b3f23');
const HAIR_L = h('#8a5630');
const TUNIC = h('#3fa66b');
const TUNIC_D = h('#2b7a4d');
const SCARF = h('#f2c14e');
const PANTS = h('#38405a');
const BOOTS = h('#5a3a22');
const SWORD = h('#dfe7f2');
const SWORD_D = h('#9fb0c8');
const HILT = h('#b07a3a');
const DARK = h('#241a2c');
const SLASH = h('#f5f7e8');

type ArmorVariant = 'none' | 'leather' | 'demon';
type WeaponVariant = 'rusty' | 'iron' | 'warden';

interface RegaraPalette {
  body: RGBA;
  bodyD: RGBA;
  belt: RGBA;
  trim?: RGBA;
  pauldron?: RGBA;
  sword: RGBA;
  swordD: RGBA;
  hilt: RGBA;
  slash: RGBA;
}

function getRegaraPalette(armor: ArmorVariant, weapon: WeaponVariant): RegaraPalette {
  const baseArmor =
    armor === 'leather'
      ? { body: h('#8a5a34'), bodyD: h('#643e21'), belt: h('#3d2514'), trim: h('#b58453') }
      : armor === 'demon'
        ? { body: h('#3c2d4d'), bodyD: h('#281c36'), belt: h('#1b1224'), trim: h('#c24858'), pauldron: h('#523a63') }
        : { body: TUNIC, bodyD: TUNIC_D, belt: h('#6b4a2a') };

  const baseWeapon =
    weapon === 'iron'
      ? { sword: h('#eef4fb'), swordD: h('#b4c4d8'), hilt: h('#7b8fa8'), slash: h('#eef4fb') }
      : weapon === 'warden'
        ? { sword: h('#8cffb8'), swordD: h('#3fa66b'), hilt: h('#f2c14e'), slash: h('#b8ffd4') }
        : { sword: SWORD, swordD: SWORD_D, hilt: HILT, slash: SLASH };

  return { ...baseArmor, ...baseWeapon };
}

function drawRegaraSide(anim: string, i: number, armor: ArmorVariant = 'none', weapon: WeaponVariant = 'rusty'): Canvas {
  // menghadap kanan
  const c = new Canvas(16, 24);
  const pal = getRegaraPalette(armor, weapon);
  let bob = 0;
  let l1 = 0;
  let l2 = 0;
  if (anim === 'idle') bob = i === 0 ? 0 : 1;
  if (anim === 'walk') {
    bob = i % 2;
    l1 = i % 2 === 0 ? -1 : 1;
    l2 = -l1;
  }
  if (anim === 'dash') {
    bob = 1;
    l1 = -2;
    l2 = 1;
  }
  // kaki
  c.box(6, 17 + bob + l2, 3, 5, shade(PANTS, 0.8));
  c.box(6, 22 + bob + l2, 4, 2, shade(BOOTS, 0.8));
  c.box(8, 17 + bob + l1, 3, 5, PANTS);
  c.box(8, 22 + bob + l1, 4, 2, BOOTS);
  // badan (tunik / rompi kulit / zirah iblis)
  c.box(5, 12 + bob, 6, 5, pal.body);
  c.rect(5, 16 + bob, 6, 1, pal.belt);
  c.rect(6, 12 + bob, 1, 4, pal.bodyD);
  if (armor === 'leather' && pal.trim) {
    c.rect(7, 12 + bob, 1, 4, pal.trim);
    c.set(8, 16 + bob, SCARF);
  }
  if (armor === 'demon' && pal.trim) {
    c.rect(5, 13 + bob, 6, 1, pal.trim);
    if (pal.pauldron) c.box(8, 11 + bob, 3, 2, pal.pauldron);
  }
  // syal
  c.rect(5, 10 + bob, 6, 2, armor === 'demon' ? pal.trim ?? SCARF : SCARF);
  c.rect(4, 10 + bob, 1, 2, shade(armor === 'demon' ? pal.trim ?? SCARF : SCARF, 0.85));
  // tangan depan
  c.box(9, 12 + bob, 2, 4, armor === 'demon' ? pal.bodyD : SKIN);
  // kepala
  c.box(5, 3 + bob, 7, 7, SKIN, OUTLINE);
  c.rect(4, 2 + bob, 7, 3, HAIR);
  c.rect(4, 4 + bob, 2, 4, HAIR);
  c.rect(5, 2 + bob, 3, 1, HAIR_L);
  c.set(9, 7 + bob, DARK);
  // pedang tersarung
  if (anim !== 'attack' && anim !== 'parry') {
    const bladeLen = weapon === 'rusty' ? 4 : weapon === 'iron' ? 5 : 6;
    c.rect(12, 13 + bob, 1, bladeLen, pal.swordD);
    c.rect(11, 12 + bob, 3, 1, pal.hilt);
  }
  if (anim === 'attack') {
    if (i === 0) {
      c.line(11, 11, 13, weapon === 'rusty' ? 6 : 5, pal.sword);
      c.set(11, 12, pal.hilt);
    } else if (i === 1) {
      c.line(11, 14, 15, 14, pal.sword);
      c.line(12, 13, 15, 13, pal.slash);
      c.line(12, 15, 15, 15, pal.slash);
      c.rect(10, 13, 2, 3, SKIN);
    } else {
      c.line(11, 15, 14, 19, pal.swordD);
      c.set(12, 20, pal.slash);
    }
  }
  if (anim === 'parry') {
    c.line(11, 9, 14, 9, pal.hilt);
    c.line(14, 9, 15, 12, pal.sword);
    c.line(15, 12, 14, 15, pal.sword);
    c.line(12, 10, 13, 14, pal.slash);
  }
  return c;
}

function drawRegara(
  anim: string,
  dir: 'down' | 'up' | 'left' | 'right',
  i: number,
  armor: ArmorVariant = 'none',
  weapon: WeaponVariant = 'rusty',
): Canvas {
  if (dir === 'left') return drawRegaraSide(anim, i, armor, weapon).flippedH();
  if (dir === 'right') return drawRegaraSide(anim, i, armor, weapon);
  const c = new Canvas(16, 24);
  const pal = getRegaraPalette(armor, weapon);
  let bob = 0;
  let l1 = 0;
  let l2 = 0;
  if (anim === 'idle') bob = i === 0 ? 0 : 1;
  if (anim === 'walk') {
    bob = i % 2;
    l1 = i % 2 === 0 ? -1 : 1;
    l2 = -l1;
  }
  if (anim === 'dash') {
    bob = 1;
    l1 = -2;
    l2 = 1;
  }
  // kaki
  c.box(5, 17 + bob + l1, 2, 5, PANTS);
  c.box(5, 22 + bob + l1, 3, 2, BOOTS);
  c.box(9, 17 + bob + l2, 2, 5, PANTS);
  c.box(9, 22 + bob + l2, 3, 2, BOOTS);
  // badan (tunik / rompi kulit / zirah iblis)
  c.box(4, 12 + bob, 8, 5, pal.body);
  c.rect(4, 16 + bob, 8, 1, pal.belt);
  c.rect(4, 12 + bob, 1, 4, pal.bodyD);
  c.rect(11, 12 + bob, 1, 4, pal.bodyD);
  if (armor === 'leather' && pal.trim) {
    c.rect(6, 12 + bob, 1, 4, pal.trim);
    c.rect(9, 12 + bob, 1, 4, pal.trim);
    c.set(7, 16 + bob, SCARF);
    c.set(8, 16 + bob, SCARF);
  }
  if (armor === 'demon' && pal.trim) {
    c.rect(5, 13 + bob, 6, 1, pal.trim);
    c.set(7, 14 + bob, pal.trim);
    c.set(8, 14 + bob, pal.trim);
    if (pal.pauldron) {
      c.box(2, 11 + bob, 3, 2, pal.pauldron);
      c.box(11, 11 + bob, 3, 2, pal.pauldron);
    }
  }
  // syal
  const neckColor = armor === 'demon' ? pal.trim ?? SCARF : SCARF;
  c.rect(4, 10 + bob, 8, 2, neckColor);
  c.rect(3, 11 + bob, 1, 2, shade(neckColor, 0.85));
  // tangan
  c.box(2, 12 + bob, 2, 4, armor === 'demon' ? pal.bodyD : SKIN);
  c.box(12, 12 + bob, 2, 4, armor === 'demon' ? pal.bodyD : SKIN);
  // kepala
  c.box(4, 3 + bob, 8, 7, SKIN, OUTLINE);
  if (dir === 'up') {
    c.rect(4, 3 + bob, 8, 5, HAIR);
    c.rect(3, 4 + bob, 1, 4, HAIR);
    c.rect(12, 4 + bob, 1, 4, HAIR);
    c.rect(6, 3 + bob, 2, 1, HAIR_L);
  } else {
    c.rect(4, 3 + bob, 8, 3, HAIR);
    c.rect(4, 4 + bob, 1, 3, HAIR);
    c.rect(11, 4 + bob, 1, 3, HAIR);
    c.rect(6, 3 + bob, 2, 1, HAIR_L);
    c.set(6, 7 + bob, DARK);
    c.set(9, 7 + bob, DARK);
  }
  // pedang tersarung
  if (anim !== 'attack' && anim !== 'parry') {
    const bladeLen = weapon === 'rusty' ? 4 : weapon === 'iron' ? 5 : 6;
    c.rect(13, 12 + bob, 1, bladeLen, pal.swordD);
    c.rect(12, 11 + bob, 3, 1, pal.hilt);
  }
  if (anim === 'attack') {
    if (dir === 'down') {
      if (i === 0) {
        c.line(12, 12, 14, weapon === 'rusty' ? 7 : 6, pal.sword);
        c.set(12, 13, pal.hilt);
      } else if (i === 1) {
        for (let x = 4; x <= 12; x++) {
          const y = 22 - Math.round(Math.abs(x - 8) * 0.4);
          c.set(x, y, pal.slash);
          if (x > 5 && x < 11) c.set(x, y + 1, pal.sword);
        }
        c.rect(11, 12, 2, 3, SKIN);
      } else {
        c.line(8, 21, 4, 18, pal.swordD);
        c.set(4, 17, pal.slash);
      }
    } else {
      if (i === 0) {
        c.line(12, 12, 14, weapon === 'rusty' ? 7 : 6, pal.sword);
        c.set(12, 13, pal.hilt);
      } else if (i === 1) {
        for (let x = 4; x <= 12; x++) {
          const y = 1 + Math.round(Math.abs(x - 8) * 0.4);
          c.set(x, y, pal.slash);
          if (x > 5 && x < 11) c.set(x, y + 1, pal.sword);
        }
        c.rect(11, 10, 2, 3, SKIN);
      } else {
        c.line(8, 2, 4, 5, pal.swordD);
        c.set(4, 6, pal.slash);
      }
    }
  }
  if (anim === 'parry') {
    if (dir === 'down') {
      for (let x = 3; x <= 12; x++) {
        const y = 21 + Math.round(Math.abs(x - 8) * 0.6);
        c.set(x, Math.min(23, y), x % 2 === 0 ? pal.hilt : pal.slash);
      }
    } else {
      for (let x = 3; x <= 12; x++) {
        const y = 2 - Math.round(Math.abs(x - 8) * 0.6);
        c.set(x, Math.max(0, y), x % 2 === 0 ? pal.hilt : pal.slash);
      }
    }
  }
  return c;
}

function regaraFrame(
  anim: string,
  dir: 'down' | 'up' | 'left' | 'right',
  i: number,
  armor: ArmorVariant = 'none',
  weapon: WeaponVariant = 'rusty',
): Canvas {
  return drawRegara(anim, dir, i, armor, weapon).addOutline(withAlpha(OUTLINE, 120));
}

function bossWyvernFrame(i: number): Canvas {
  const c = new Canvas(36, 32);
  const flap = i % 2 === 0 ? -3 : 2;
  const bob = i % 2 === 0 ? -1 : 1;
  // sayap naga lebar
  c.box(1, 7 + flap, 11, 8, h('#4a1936'));
  c.box(24, 7 + flap, 11, 8, h('#4a1936'));
  c.line(1, 6 + flap, 12, 12 + bob, h('#8c2f55'));
  c.line(34, 6 + flap, 23, 12 + bob, h('#8c2f55'));
  // ekor panjang melengkung
  c.box(15, 22 + bob, 6, 8, h('#3b132b'));
  c.rect(17, 27 + bob, 2, 4, h('#f29c38'));
  // tubuh & dada bara
  c.box(12, 9 + bob, 12, 14, h('#611e42'));
  c.box(14, 12 + bob, 8, 8, h('#9e3656'));
  c.rect(16, 14 + bob, 4, 5, h('#f2c14e'));
  // kepala bertanduk
  c.box(13, 3 + bob, 10, 7, h('#4d1636'));
  c.line(13, 3 + bob, 10, 0, h('#260b1b'));
  c.line(22, 3 + bob, 25, 0, h('#260b1b'));
  c.set(15, 6 + bob, h('#ff5a3c'));
  c.set(20, 6 + bob, h('#ff5a3c'));
  return c.addOutline(withAlpha(OUTLINE, 220));
}

function demonGolemFrame(i: number): Canvas {
  const c = new Canvas(28, 32);
  const bob = i % 2;
  const step = i % 4 < 2 ? 1 : -1;
  // kaki batu besar
  c.box(6, 23 + bob, 6, 7 + (step > 0 ? 0 : -1), h('#343844'));
  c.box(16, 23 + bob, 6, 7 + (step < 0 ? 0 : -1), h('#343844'));
  // lengan raksasa
  c.box(1, 10 + bob, 5, 13, h('#454a59'));
  c.box(22, 10 + bob, 5, 13, h('#454a59'));
  c.box(1, 20 + bob, 5, 3, h('#2a2d36'));
  c.box(22, 20 + bob, 5, 3, h('#2a2d36'));
  // badan obsidian masif
  c.box(6, 8 + bob, 16, 16, h('#4b5163'));
  c.box(8, 10 + bob, 12, 6, h('#616980'));
  // retakan inti oranye-bara
  c.rect(12, 13 + bob, 4, 4, h('#f29c38'));
  c.rect(13, 14 + bob, 2, 2, h('#f2c14e'));
  // kepala kecil berbingkai batu
  c.box(9, 2 + bob, 10, 7, h('#3b3f4d'));
  c.set(11, 5 + bob, h('#f2c14e'));
  c.set(16, 5 + bob, h('#f2c14e'));
  return c.addOutline(withAlpha(OUTLINE, 220));
}

function demonFlyerFrame(i: number): Canvas {
  const c = new Canvas(24, 24);
  const flap = i % 2 === 0 ? -2 : 2;
  const bob = i % 2 === 0 ? -1 : 1;
  // sayap kelelawar gelap (kiri & kanan)
  c.box(2, 7 + flap, 7, 5, h('#3d1f47'));
  c.box(1, 5 + flap, 4, 4, h('#3d1f47'));
  c.box(15, 7 + flap, 7, 5, h('#3d1f47'));
  c.box(19, 5 + flap, 4, 4, h('#3d1f47'));
  c.line(1, 5 + flap, 8, 10 + bob, h('#6e3a7a'));
  c.line(22, 5 + flap, 15, 10 + bob, h('#6e3a7a'));
  // tubuh melayang
  c.box(9, 7 + bob, 6, 10, h('#4a1f3d'));
  c.box(10, 8 + bob, 4, 5, h('#7a2f52'));
  // tanduk
  c.line(9, 7 + bob, 7, 3 + bob, h('#2a1526'));
  c.line(14, 7 + bob, 16, 3 + bob, h('#2a1526'));
  // mata & inti energi oranye-emas
  c.set(10, 10 + bob, h('#ff5a3c'));
  c.set(13, 10 + bob, h('#ff5a3c'));
  c.box(11, 13 + bob, 2, 2, h('#f2c14e'));
  return c.addOutline(withAlpha(OUTLINE, 210));
}

function demonImpFrame(i: number): Canvas {
  const c = new Canvas(16, 16);
  const bob = i % 2;
  const step = i % 4 < 2 ? 1 : -1;
  // kaki cepat
  c.box(5, 12 + bob, 2, 3 + (step > 0 ? 0 : -1), h('#5c1928'));
  c.box(9, 12 + bob, 2, 3 + (step < 0 ? 0 : -1), h('#5c1928'));
  // ekor kecil
  c.line(11, 10 + bob, 14, 8 - bob, h('#d64550'));
  c.set(14, 7 - bob, h('#f2c14e'));
  // tubuh mungil merah menyala
  c.box(5, 6 + bob, 6, 6, h('#c23645'));
  c.box(6, 7 + bob, 4, 3, h('#e05660'));
  // tanduk kecil
  c.set(5, 4 + bob, h('#2b1520'));
  c.set(10, 4 + bob, h('#2b1520'));
  c.set(6, 5 + bob, h('#4a1f33'));
  c.set(9, 5 + bob, h('#4a1f33'));
  // mata kuning tajam
  c.set(6, 8 + bob, h('#f2c14e'));
  c.set(9, 8 + bob, h('#f2c14e'));
  return c.addOutline(withAlpha(OUTLINE, 200));
}

// ---------- musuh ----------
function slimeFrame(i: number): Canvas {
  const c = new Canvas(16, 16);
  const heights = [8, 10, 9, 7];
  const hh = heights[i % 4]!;
  const cy = 15 - hh / 2;
  const rx = 7 - (i === 1 ? 1 : 0);
  c.ellipse(8, cy + 1, rx, hh / 2, h('#2f8f52'));
  c.ellipse(8, cy, rx - 1, hh / 2 - 1, h('#6fd36f'));
  c.ellipse(6, cy - hh / 4, 2, 1, h('#c4f5b0'));
  c.set(5, 10, DARK);
  c.set(6, 10, DARK);
  c.set(10, 10, DARK);
  c.set(11, 10, DARK);
  c.set(5, 11, h('#f5f7e8'));
  c.set(10, 11, h('#f5f7e8'));
  c.rect(7, 12, 2, 1, h('#1f5e38'));
  return c.addOutline(withAlpha(OUTLINE, 200));
}

function demonGruntFrame(i: number): Canvas {
  const c = new Canvas(16, 24);
  const bob = i % 2;
  const leg = i % 4 < 2 ? 1 : -1;
  // kaki
  c.box(5, 18 + bob, 2, 4 + leg, h('#4a1f33'));
  c.box(9, 18 + bob, 2, 4 - leg, h('#4a1f33'));
  // badan
  c.box(4, 11 + bob, 8, 7, h('#8a2f4a'));
  c.rect(5, 13 + bob, 6, 2, h('#b0425c'));
  // tangan bercakar
  c.box(1, 12 + bob, 3, 5, h('#6d2439'));
  c.box(12, 12 + bob, 3, 5, h('#6d2439'));
  c.set(1, 17 + bob, h('#f2c14e'));
  c.set(3, 17 + bob, h('#f2c14e'));
  c.set(12, 17 + bob, h('#f2c14e'));
  c.set(14, 17 + bob, h('#f2c14e'));
  // kepala
  c.box(4, 4 + bob, 8, 7, h('#a63a52'), OUTLINE);
  // tanduk
  c.rect(4, 2 + bob, 2, 2, h('#e6dcc8'));
  c.rect(10, 2 + bob, 2, 2, h('#e6dcc8'));
  c.set(3, 1 + bob, h('#e6dcc8'));
  c.set(12, 1 + bob, h('#e6dcc8'));
  // mata
  c.rect(5, 7 + bob, 2, 1, h('#ffd447'));
  c.rect(9, 7 + bob, 2, 1, h('#ffd447'));
  c.rect(6, 10 + bob, 4, 1, DARK);
  return c.addOutline(withAlpha(OUTLINE, 140));
}

function demonBruteFrame(i: number): Canvas {
  const c = new Canvas(24, 28);
  const bob = i % 2;
  const arm = i % 4 < 2 ? 1 : 0;
  // kaki
  c.box(7, 21 + bob, 4, 6, h('#3d3450'));
  c.box(13, 21 + bob, 4, 6, h('#3d3450'));
  // badan
  c.box(5, 10 + bob, 14, 12, h('#5d4a78'));
  c.rect(8, 13 + bob, 8, 6, h('#7a5f9a'));
  c.rect(8, 18 + bob, 8, 2, h('#3d3450'));
  // lengan besar
  c.box(0, 11 + bob + arm, 5, 9, h('#4b3c63'));
  c.box(19, 11 + bob - arm, 5, 9, h('#4b3c63'));
  c.box(1, 20 + bob + arm, 4, 2, h('#8d7aa8'));
  c.box(19, 20 + bob - arm, 4, 2, h('#8d7aa8'));
  // kepala
  c.box(8, 3 + bob, 8, 7, h('#6a5687'), OUTLINE);
  c.rect(7, 1 + bob, 2, 3, h('#d9cdb8'));
  c.rect(15, 1 + bob, 2, 3, h('#d9cdb8'));
  c.rect(10, 6 + bob, 2, 1, h('#ff6b4a'));
  c.rect(13, 6 + bob, 2, 1, h('#ff6b4a'));
  c.rect(11, 8 + bob, 2, 1, DARK);
  return c.addOutline(withAlpha(OUTLINE, 140));
}

function bossFrame(i: number): Canvas {
  const c = new Canvas(32, 40);
  const bob = i % 2;
  const leg = i % 4 < 2 ? 1 : 0;
  // kaki
  c.box(10, 30 + bob, 5, 9 + leg, h('#2a2238'));
  c.box(17, 30 + bob, 5, 9 - leg, h('#2a2238'));
  // jubah
  c.box(7, 16 + bob, 18, 16, h('#43214a'));
  c.rect(12, 18 + bob, 8, 12, h('#7a2f5c'));
  c.rect(14, 21 + bob, 4, 4, h('#f2c14e'));
  // pundak
  c.box(3, 15 + bob, 6, 5, h('#5b3a6b'));
  c.box(23, 15 + bob, 6, 5, h('#5b3a6b'));
  // tangan + kapak
  c.box(2, 20 + bob, 4, 8, h('#5b3a6b'));
  c.box(26, 20 + bob, 4, 8, h('#5b3a6b'));
  c.rect(28, 8 + bob, 2, 22, h('#8a6a48'));
  c.box(24, 7 + bob, 7, 8, h('#c7cedb'), OUTLINE);
  c.rect(25, 9 + bob, 4, 2, h('#8a94a8'));
  // kepala
  c.box(11, 5 + bob, 10, 10, h('#5b3a6b'), OUTLINE);
  // tanduk besar
  c.line(11, 5 + bob, 7, 1 + bob, h('#e6dcc8'));
  c.line(12, 5 + bob, 8, 2 + bob, h('#e6dcc8'));
  c.line(21, 5 + bob, 25, 1 + bob, h('#e6dcc8'));
  c.line(20, 5 + bob, 24, 2 + bob, h('#e6dcc8'));
  // mata
  c.rect(13, 10 + bob, 2, 2, h('#ff4a4a'));
  c.rect(17, 10 + bob, 2, 2, h('#ff4a4a'));
  c.rect(14, 13 + bob, 4, 1, DARK);
  return c.addOutline(withAlpha(OUTLINE, 160));
}

// ---------- NPC ----------
function npcFrame(kind: 'guildmaster' | 'clerk' | 'guard', i: number): Canvas {
  const c = new Canvas(16, 24);
  const bob = i % 2;
  const cape = kind === 'guildmaster' ? h('#9b2f3a') : kind === 'clerk' ? h('#2f4f8a') : h('#4d5a6b');
  const robe = kind === 'guildmaster' ? h('#7a2a35') : kind === 'clerk' ? h('#345d9e') : h('#8a94a8');
  // kaki
  c.box(5, 20 + bob, 2, 3, BOOTS);
  c.box(9, 20 + bob, 2, 3, BOOTS);
  // jubah
  c.box(4, 11 + bob, 8, 10, robe);
  c.rect(3, 12 + bob, 1, 9, cape);
  c.rect(12, 12 + bob, 1, 9, cape);
  c.rect(7, 12 + bob, 2, 8, shade(robe, 1.15));
  // tangan
  c.box(2, 13 + bob, 2, 4, SKIN);
  c.box(12, 13 + bob, 2, 4, SKIN);
  // kepala
  c.box(4, 4 + bob, 8, 7, SKIN, OUTLINE);
  if (kind === 'guildmaster') {
    c.rect(3, 2 + bob, 10, 3, h('#8a2f3a'));
    c.rect(4, 5 + bob, 8, 4, h('#e6e0d4'));
    c.set(6, 7 + bob, DARK);
    c.set(9, 7 + bob, DARK);
    c.rect(7, 3 + bob, 2, 2, SCARF);
  } else if (kind === 'clerk') {
    c.rect(4, 3 + bob, 8, 2, h('#3a2c24'));
    c.set(6, 7 + bob, DARK);
    c.set(9, 7 + bob, DARK);
    c.rect(5, 8 + bob, 2, 1, h('#cfe3ff'));
    c.rect(9, 8 + bob, 2, 1, h('#cfe3ff'));
    c.rect(5, 8 + bob, 1, 1, DARK);
    c.rect(10, 8 + bob, 1, 1, DARK);
  } else {
    c.rect(4, 3 + bob, 8, 4, h('#b8c2d1'));
    c.rect(7, 2 + bob, 2, 5, h('#d9e2ee'));
    c.rect(5, 7 + bob, 2, 1, DARK);
    c.rect(9, 7 + bob, 2, 1, DARK);
    // tombak
    c.rect(14, 4 + bob, 1, 18, h('#8a6a48'));
    c.rect(13, 2 + bob, 3, 2, h('#dfe7f2'));
  }
  return c.addOutline(withAlpha(OUTLINE, 130));
}

// ---------- objek dan ikon ----------
function shadowFrame(): Canvas {
  const c = new Canvas(16, 8);
  c.ellipse(8, 4, 6, 2.5, [0, 0, 0, 110]);
  return c;
}

function chestFrame(open: boolean): Canvas {
  const c = new Canvas(16, 16);
  const wood = h('#8a5a32');
  const woodD = h('#5e3c20');
  const gold = h('#f2c14e');
  if (open) {
    c.box(2, 8, 12, 7, wood, OUTLINE);
    c.rect(3, 9, 10, 4, h('#2a1c14'));
    c.rect(2, 3, 12, 4, woodD);
    c.rect(2, 3, 12, 1, gold);
    c.set(7, 8, gold);
    c.set(8, 8, gold);
    c.set(11, 10, h('#fff3b0'));
    c.set(4, 12, h('#fff3b0'));
  } else {
    c.box(2, 6, 12, 9, wood, OUTLINE);
    c.rect(2, 5, 12, 3, woodD);
    c.rect(2, 5, 12, 1, h('#a97242'));
    c.rect(7, 8, 2, 4, gold);
    c.set(7, 10, OUTLINE);
    c.rect(2, 12, 12, 1, woodD);
  }
  return c;
}

function campfireFrame(lit: boolean, i = 0): Canvas {
  const c = new Canvas(16, 16);
  // kayu
  c.line(3, 13, 12, 11, h('#6b4a2a'));
  c.line(3, 11, 12, 13, h('#563a20'));
  c.box(4, 10, 8, 2, h('#6b4a2a'), OUTLINE);
  // batu
  c.set(1, 14, h('#8a94a8'));
  c.set(2, 14, h('#8a94a8'));
  c.set(13, 14, h('#8a94a8'));
  c.set(14, 14, h('#8a94a8'));
  if (lit) {
    const f1 = i === 0 ? 0 : 1;
    c.ellipse(8, 7 - f1, 4, 5, h('#e2654f'));
    c.ellipse(8, 8 - f1, 3, 4, h('#f2a14e'));
    c.ellipse(8, 9, 2, 2, h('#ffe08a'));
    c.set(5, 3 - f1 * 2, h('#f2a14e'));
    c.set(11, 4 - f1, h('#e2654f'));
    c.set(8, 1 - f1, h('#ffe08a'));
  }
  return c;
}

function noteFrame(): Canvas {
  const c = new Canvas(12, 12);
  c.box(2, 2, 8, 9, h('#efe2c0'), OUTLINE);
  c.rect(3, 4, 6, 1, h('#8a7a5a'));
  c.rect(3, 6, 5, 1, h('#8a7a5a'));
  c.rect(3, 8, 6, 1, h('#8a7a5a'));
  c.set(8, 10, h('#b5453a'));
  return c;
}

function portalFrame(i: number): Canvas {
  const c = new Canvas(24, 32);
  c.ellipse(12, 16, 9 + (i % 2), 13, [90, 40, 160, 70]);
  c.ellipse(12, 16, 7, 11, h('#5b2f9e'));
  c.ellipse(12, 16, 5, 9, h('#8d5bd6'));
  c.ellipse(12, 16, 2, 6, h('#e6d4ff'));
  const sparks: [number, number][] = i === 0 ? [[4, 6], [19, 10], [6, 24], [17, 27]] : [[15, 4], [5, 12], [20, 20], [9, 28]];
  for (const [x, y] of sparks) c.set(x, y, h('#ffe08a'));
  return c;
}

function pickupFrame(kind: 'meat' | 'cooked' | 'key' | 'sword'): Canvas {
  const c = new Canvas(10, 10);
  if (kind === 'sword') {
    c.line(2, 8, 8, 2, h('#e0524a'));
    c.line(3, 8, 9, 2, h('#ffd9d0'));
    c.line(1, 7, 3, 9, h('#f2c14e'));
    c.rect(2, 7, 1, 1, HILT);
  } else if (kind === 'meat') {
    c.ellipse(5, 5, 3.5, 2.5, h('#c04a5a'));
    c.set(3, 4, h('#e88a8a'));
    c.rect(1, 6, 2, 1, h('#efe2c0'));
  } else if (kind === 'cooked') {
    c.ellipse(5, 5, 3.5, 2.5, h('#8a4a2a'));
    c.set(4, 4, h('#c07a4a'));
    c.rect(1, 6, 2, 1, h('#efe2c0'));
  } else {
    c.ellipse(3, 3, 2, 2, h('#f2c14e'));
    c.set(3, 3, OUTLINE);
    c.rect(4, 4, 1, 5, h('#f2c14e'));
    c.rect(5, 7, 2, 1, h('#f2c14e'));
    c.rect(5, 8, 1, 1, h('#f2c14e'));
  }
  return c.addOutline(withAlpha(OUTLINE, 200));
}

function iconFrame(kind: string): Canvas {
  const c = new Canvas(16, 16);
  if (kind === 'meat_raw') {
    c.ellipse(8, 8, 5, 4, h('#c04a5a'));
    c.ellipse(7, 7, 2, 1.5, h('#f09a9a'));
    c.rect(1, 9, 3, 2, h('#efe2c0'));
    c.set(12, 6, h('#f2c14e'));
  } else if (kind === 'meat_cooked') {
    c.ellipse(8, 8, 5, 4, h('#8a4a2a'));
    c.ellipse(7, 7, 2, 1.2, h('#d08a5a'));
    c.rect(1, 9, 3, 2, h('#efe2c0'));
    c.set(11, 5, h('#f2a14e'));
  } else if (kind === 'key') {
    c.box(3, 4, 5, 5, h('#f2c14e'), OUTLINE);
    c.set(5, 6, OUTLINE);
    c.rect(8, 6, 6, 2, h('#f2c14e'));
    c.rect(11, 8, 1, 2, h('#f2c14e'));
    c.rect(13, 8, 1, 2, h('#f2c14e'));
  } else if (kind === 'pouch') {
    // kantong kain dimensi berwarna ungu-emas
    c.ellipse(8, 10, 5, 4.5, h('#6b428a'));
    c.ellipse(7, 9, 2.5, 2, h('#8d5bd6'));
    c.rect(5, 4, 6, 3, h('#4e2e66'));
    c.rect(4, 3, 8, 2, h('#6b428a'));
    c.rect(5, 6, 6, 1, h('#f2c14e')); // tali emas
    c.set(8, 7, h('#f2c14e'));
    c.set(8, 10, h('#e6d4ff')); // kilau dimensi
  } else {
    // pedang / armor
    const blade = kind.includes('sword')
      ? kind.includes('rusty')
        ? h('#b08a6a')
        : kind.includes('warden')
          ? h('#e0524a')
          : h('#dfe7f2')
      : h('#8a94a8');
    if (kind.includes('sword')) {
      c.line(4, 12, 12, 4, blade);
      c.line(5, 12, 13, 4, h('#ffffff'));
      c.line(2, 11, 5, 14, h('#f2c14e'));
      c.line(3, 10, 6, 13, HILT);
      c.rect(4, 11, 1, 1, HILT);
    } else {
      const body = kind.includes('plate') ? h('#6a5687') : h('#9b6b3f');
      const trim = kind.includes('plate') ? h('#f2c14e') : h('#d9b07a');
      c.box(4, 3, 8, 10, body, OUTLINE);
      c.rect(2, 4, 2, 4, body);
      c.rect(12, 4, 2, 4, body);
      c.rect(7, 3, 2, 6, trim);
      c.rect(4, 11, 8, 1, trim);
    }
  }
  return c.addOutline(withAlpha(OUTLINE, 160));
}

// ---------- tileset ----------
interface Theme {
  floor: string;
  floorAlt: string;
  floorSpeck: string;
  wall: string;
  wallDark: string;
  wallTop: string;
  above: string;
  aboveAlt: string;
  path: string;
  pathAlt: string;
  mat: string;
  hazard: string;
  hazardAlt: string;
  decor: string;
  pillar: string;
  inner: string;
  rug: string;
  rugAlt: string;
}

const THEMES: Record<string, Theme> = {
  guild: {
    floor: '#8a6a48', floorAlt: '#96754f', floorSpeck: '#755838', wall: '#5d4636', wallDark: '#3a2b26',
    wallTop: '#7a3b3b', above: '#8a4646', aboveAlt: '#a85a4a', path: '#b99a6b', pathAlt: '#a8895c',
    mat: '#a63d3d', hazard: '#3d6fa6', hazardAlt: '#5b93cc', decor: '#f2c14e', pillar: '#7a6450',
    inner: '#6e4f3a', rug: '#8f2f3b', rugAlt: '#f2c14e',
  },
  forest: {
    floor: '#3f7a3a', floorAlt: '#4a8a42', floorSpeck: '#2f6130', wall: '#4f5f3a', wallDark: '#2c3a24',
    wallTop: '#2f6130', above: '#2c6b34', aboveAlt: '#4a9a4a', path: '#a8895c', pathAlt: '#967a50',
    mat: '#8a6a48', hazard: '#3d6fa6', hazardAlt: '#6fb2e0', decor: '#f2c14e', pillar: '#6b4a2a',
    inner: '#4a8a42', rug: '#7a5a3a', rugAlt: '#f2c14e',
  },
  demon1: {
    floor: '#2a1f36', floorAlt: '#33263f', floorSpeck: '#1d1526', wall: '#3a2748', wallDark: '#1a1124',
    wallTop: '#2a1a3a', above: '#452a5e', aboveAlt: '#6a3f8a', path: '#4a3552', pathAlt: '#3f2c48',
    mat: '#7a2f5c', hazard: '#c0432f', hazardAlt: '#f2783a', decor: '#a86fe0', pillar: '#4a3560',
    inner: '#33263f', rug: '#5b2f6e', rugAlt: '#e6a84e',
  },
  demon2: {
    floor: '#3a2328', floorAlt: '#44292e', floorSpeck: '#2a181c', wall: '#4f2a30', wallDark: '#22131a',
    wallTop: '#3d1f2a', above: '#5f2a3a', aboveAlt: '#8a3f4a', path: '#5a3a3a', pathAlt: '#4c3030',
    mat: '#8a2f3a', hazard: '#d9542f', hazardAlt: '#ffb04a', decor: '#e2654f', pillar: '#6a3f48',
    inner: '#472b30', rug: '#7a2a36', rugAlt: '#f2c14e',
  },
  cave: {
    floor: '#4a4a52', floorAlt: '#54545e', floorSpeck: '#3a3a42', wall: '#3a3a44', wallDark: '#20202a',
    wallTop: '#5a5a66', above: '#2f3038', aboveAlt: '#6a6a78', path: '#6a6258', pathAlt: '#5d564d',
    mat: '#7a6a4a', hazard: '#2f5f8a', hazardAlt: '#4f8fc0', decor: '#f2c14e', pillar: '#5a5a66',
    inner: '#56565f', rug: '#8a3a3a', rugAlt: '#f2c14e',
  },
};

function buildTileset(themeName: string): Canvas {
  const t = THEMES[themeName]!;
  const cols = 48;
  const sheet = new Canvas(cols * 16, 16);
  const r = rng(themeName.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0));
  const floor = h(t.floor);
  const floorAlt = h(t.floorAlt);
  const speck = h(t.floorSpeck);

  const tile = (i: number, fn: (c: Canvas) => void) => {
    const c = new Canvas(16, 16);
    fn(c);
    sheet.blit(c, i * 16, 0);
  };
  const noiseTile = (c: Canvas, base: RGBA, alt: RGBA, sp: RGBA, count = 8) => {
    c.fill(base);
    for (let k = 0; k < count; k++) {
      const x = Math.floor(r() * 16);
      const y = Math.floor(r() * 16);
      c.set(x, y, alt);
    }
    for (let k = 0; k < 5; k++) c.set(Math.floor(r() * 16), Math.floor(r() * 16), sp);
  };

  // 0 floor A
  tile(0, (c) => noiseTile(c, floor, floorAlt, speck, 10));
  // 1 floor B
  tile(1, (c) => {
    noiseTile(c, floorAlt, floor, speck, 6);
    c.rect(2, 2, 1, 1, speck);
    c.rect(11, 10, 2, 1, speck);
  });
  // 2 wall
  tile(2, (c) => {
    c.fill(h(t.wall));
    for (let y = 0; y < 16; y += 4) c.rect(0, y, 16, 1, h(t.wallDark));
    for (let y = 0; y < 16; y += 4) {
      const off = (y / 4) % 2 === 0 ? 0 : 8;
      for (let x = off; x < 16; x += 8) c.rect(x, y, 1, 4, h(t.wallDark));
    }
    c.rect(0, 0, 16, 1, shade(h(t.wall), 1.25));
    c.rect(0, 15, 16, 1, h(t.wallDark));
  });
  // 3 wallTop / atap
  tile(3, (c) => {
    c.fill(h(t.wallTop));
    for (let y = 0; y < 16; y += 5) c.rect(0, y, 16, 1, h(t.wallDark));
    for (let y = 0; y < 16; y += 5) {
      const off = (y / 5) % 2 === 0 ? 0 : 6;
      for (let x = off; x < 16; x += 12) c.rect(x, y, 1, 5, h(t.wallDark));
    }
    c.rect(0, 0, 16, 1, shade(h(t.wallTop), 1.3));
  });
  // 4 above (tajuk / lengkungan)
  tile(4, (c) => {
    if (themeName === 'cave') {
      c.fill(withAlpha(h(t.above), 0));
      c.ellipse(8, 0, 7, 9, h(t.above));
      c.ellipse(5, 2, 3, 5, h(t.aboveAlt));
      c.set(11, 8, h(t.aboveAlt));
    } else {
      c.fill(h(t.above));
      c.ellipse(4, 4, 4, 3, h(t.aboveAlt));
      c.ellipse(11, 9, 4, 3, h(t.aboveAlt));
      c.ellipse(6, 12, 3, 2, shade(h(t.above), 0.8));
      c.set(13, 3, h(t.aboveAlt));
    }
  });
  // 5 path A
  tile(5, (c) => {
    c.fill(h(t.path));
    for (let k = 0; k < 14; k++) c.set(Math.floor(r() * 16), Math.floor(r() * 16), h(t.pathAlt));
    c.set(3, 5, shade(h(t.path), 0.8));
    c.set(12, 11, shade(h(t.path), 0.8));
  });
  // 6 path B
  tile(6, (c) => {
    c.fill(h(t.pathAlt));
    for (let k = 0; k < 10; k++) c.set(Math.floor(r() * 16), Math.floor(r() * 16), h(t.path));
    c.set(6, 3, shade(h(t.pathAlt), 0.8));
    c.set(10, 13, shade(h(t.pathAlt), 0.8));
  });
  // 7 mat / pintu
  tile(7, (c) => {
    c.fill(h(t.mat));
    c.box(1, 1, 14, 14, withAlpha(h(t.mat), 0), h(t.rugAlt));
    c.rect(4, 4, 8, 8, shade(h(t.mat), 1.2));
    c.rect(6, 0, 4, 16, withAlpha(h(t.rugAlt), 90));
  });
  // 8 hazard
  tile(8, (c) => {
    c.fill(h(t.hazard));
    for (let y = 2; y < 16; y += 5) {
      for (let x = 0; x < 16; x++) if ((x + y) % 6 < 3) c.set(x, y, h(t.hazardAlt));
    }
    c.set(2, 1, h(t.hazardAlt));
    c.set(10, 8, h(t.hazardAlt));
  });
  // 9 decor kecil (transparan)
  tile(9, (c) => {
    const col = h(t.decor);
    if (themeName === 'guild' || themeName === 'forest') {
      c.set(8, 6, col);
      c.set(8, 7, col);
      c.set(7, 7, col);
      c.set(9, 7, col);
      c.set(8, 8, h('#3f7a3a'));
      c.set(8, 9, h('#3f7a3a'));
      c.set(6, 8, col);
      c.set(10, 9, col);
    } else if (themeName === 'cave') {
      c.rect(6, 9, 4, 2, h('#8a94a8'));
      c.rect(7, 8, 2, 1, h('#b8c2d1'));
    } else {
      c.line(7, 5, 9, 9, col);
      c.line(9, 5, 7, 9, col);
      c.set(8, 4, shade(col, 1.3));
      c.set(8, 10, shade(col, 0.7));
    }
  });
  // 10 pillar / pagar (solid)
  tile(10, (c) => {
    c.fill(h(t.pillar));
    c.rect(0, 0, 16, 2, shade(h(t.pillar), 1.3));
    c.rect(0, 14, 16, 2, h(t.wallDark));
    c.rect(0, 0, 1, 16, h(t.wallDark));
    c.rect(15, 0, 1, 16, h(t.wallDark));
    c.rect(7, 2, 1, 12, shade(h(t.pillar), 0.75));
  });
  // 11 inner
  tile(11, (c) => {
    c.fill(h(t.inner));
    for (let y = 0; y < 16; y += 8) c.rect(0, y, 16, 1, shade(h(t.inner), 0.8));
    for (let x = 0; x < 16; x += 8) c.rect(x, 0, 1, 16, shade(h(t.inner), 0.8));
  });
  // 12 rug
  tile(12, (c) => {
    c.fill(h(t.rug));
    c.box(1, 1, 14, 14, h(t.rug), h(t.rugAlt));
    c.rect(5, 5, 6, 6, withAlpha(h(t.rugAlt), 120));
  });
  // 13 sign
  tile(13, (c) => {
    c.fill(floorAlt);
    c.rect(2, 2, 12, 9, h('#8a6a48'));
    c.box(2, 2, 12, 9, h('#8a6a48'), h('#3a2b26'));
    c.rect(4, 4, 8, 1, h('#efe2c0'));
    c.rect(4, 6, 6, 1, h('#efe2c0'));
    c.rect(7, 11, 2, 4, h('#5e3c20'));
  });
  // 14 dark wall
  tile(14, (c) => {
    c.fill(h(t.wallDark));
    for (let k = 0; k < 12; k++) c.set(Math.floor(r() * 16), Math.floor(r() * 16), h(t.wall));
  });
  // 15 void / tebing
  tile(15, (c) => {
    c.fill(shade(h(t.wallDark), 0.55));
    c.rect(0, 0, 16, 1, h(t.wallDark));
  });

  // ---------- tile tambahan 16..47: bangunan kota, jalan, vegetasi, batu ----------
  const plaster = h('#d2bd98');
  const plasterD = h('#b39b76');
  const beam = h('#5a3e2a');
  const beamD = h('#3c281b');
  const glass = h('#7fb6d9');
  const glassL = h('#c9ecff');
  const glassD = h('#3f6b8c');
  const roofA = h('#8a3b36');
  const roofB = h('#7a3230');
  const roofD = h('#54211f');
  const roofL = h('#b25c4a');
  const cobble = h('#9a9086');
  const cobbleA = h('#887e74');
  const cobbleD = h('#655c54');
  const leafA = h('#2f6b34');
  const leafB = h('#3f8a42');
  const leafC = h('#5fb35a');
  const leafD = h('#1f4a28');
  const stoneA = h('#8a94a8');
  const stoneD = h('#5d6678');
  const stoneL = h('#b8c2d1');
  const trunkA = h('#6b4a2a');
  const trunkD = h('#44301c');
  const trunkL = h('#8a6238');
  const TP = withAlpha(leafA, 0);

  const drawShingles = (c: Canvas, base: RGBA, dark: RGBA, light: RGBA) => {
    c.fill(base);
    for (let y = 0; y < 16; y += 4) {
      c.rect(0, y, 16, 1, dark);
      const off = (y / 4) % 2 === 0 ? 0 : 4;
      for (let x = off; x < 16; x += 8) c.rect(x, y, 1, 4, dark);
      c.rect(0, y + 1, 16, 1, light);
    }
  };
  const drawTownWall = (c: Canvas) => {
    c.fill(plaster);
    for (let k = 0; k < 8; k++) c.set(3 + Math.floor(r() * 10), 3 + Math.floor(r() * 5), plasterD);
    c.rect(0, 0, 2, 16, beam);
    c.rect(14, 0, 2, 16, beam);
    c.rect(0, 0, 16, 2, beam);
    c.rect(0, 14, 16, 2, beamD);
    c.rect(2, 2, 1, 12, withAlpha(beamD, 70));
    c.rect(13, 2, 1, 12, withAlpha(beamD, 70));
  };
  const drawCobble = (c: Canvas) => {
    c.fill(cobbleD);
    for (let row = 0; row < 4; row++) {
      for (let col = -1; col < 5; col++) {
        const x0 = col * 5 + (row % 2 ? 2 : 0) + 1;
        const y0 = row * 4;
        const colr = (col + row) % 3 === 0 ? cobble : cobbleA;
        c.rect(x0 + 1, y0, 4, 1, colr);
        c.rect(x0, y0 + 1, 6, 3, colr);
        c.set(x0 + 2, y0 + 1, stoneL);
      }
    }
  };
  type LeafPal = { a: RGBA; b: RGBA; c: RGBA; d: RGBA };
  const drawCanopy = (c: Canvas, top: boolean, p: LeafPal) => {
    if (top) {
      c.ellipse(8, 9, 9, 10, p.d);
      c.rect(0, 9, 16, 7, p.d);
      c.ellipse(8, 10, 8, 9, p.a);
      c.rect(0, 11, 16, 5, p.a);
      c.ellipse(5, 7, 4, 3, p.b);
      c.ellipse(11, 9, 3, 2.5, p.b);
      c.ellipse(4, 5, 2.5, 1.6, p.c);
      c.set(12, 8, p.c);
      c.set(13, 12, p.c);
    } else {
      c.rect(0, 0, 16, 9, p.a);
      c.ellipse(8, 9, 8, 6.5, p.a);
      c.ellipse(4, 4, 4, 3, p.b);
      c.ellipse(11, 6, 3.5, 3, p.b);
      c.ellipse(7, 9, 4, 3, p.b);
      c.ellipse(8, 13, 6, 2.5, p.d);
      c.set(5, 5, p.c);
      c.set(4, 6, p.c);
      c.set(10, 4, p.c);
      c.set(12, 8, p.c);
    }
  };
  const drawPine = (c: Canvas, top: boolean, p: { a: RGBA; b: RGBA; c: RGBA; d: RGBA }) => {
    c.fill(TP);
    if (top) {
      for (let y = 0; y < 16; y++) {
        const half = Math.min(8, Math.max(1, Math.round((y + 2) * 0.55)));
        c.rect(8 - half, y, half * 2, 1, y % 4 === 3 ? p.d : p.a);
        c.rect(8 - Math.max(0, half - 2), y, 2, 1, p.b);
      }
      c.set(8, 0, p.c);
    } else {
      for (let y = 0; y < 16; y++) {
        const half = y < 10 ? Math.min(8, 6 + Math.floor(y / 3)) : Math.max(0, 9 - (y - 9));
        c.rect(8 - half, y, half * 2, 1, y > 13 || y % 5 === 4 ? p.d : p.a);
      }
      c.rect(4, 3, 3, 1, p.b);
      c.rect(9, 6, 3, 1, p.b);
      c.rect(5, 10, 4, 1, p.c);
      c.rect(7, 15, 2, 1, p.d);
    }
  };

  // 16 tembok rumah kota
  tile(16, drawTownWall);
  // 17 tembok + jendela
  tile(17, (c) => {
    drawTownWall(c);
    c.box(3, 3, 10, 9, beam, beamD);
    c.rect(4, 4, 8, 7, glass);
    c.rect(4, 4, 8, 2, glassL);
    c.rect(7, 4, 1, 7, beam);
    c.rect(4, 7, 8, 1, beam);
    c.rect(10, 9, 2, 2, glassD);
    c.rect(3, 12, 10, 1, beamD);
  });
  // 18 pintu rumah
  tile(18, (c) => {
    drawTownWall(c);
    c.box(2, 1, 12, 15, beamD, beamD);
    c.box(3, 2, 10, 14, h('#7a4a26'), h('#4a2c18'));
    for (const x of [5, 8, 11]) c.rect(x, 3, 1, 12, h('#5e3820'));
    c.rect(4, 3, 1, 12, h('#9a6238'));
    c.rect(11, 8, 2, 2, h('#f2c14e'));
    c.rect(3, 2, 10, 1, h('#8a5a32'));
  });
  // 19 genteng A
  tile(19, (c) => drawShingles(c, roofA, roofD, h('#9e4c40')));
  // 20 genteng B
  tile(20, (c) => {
    drawShingles(c, roofB, roofD, h('#8e4038'));
    c.set(5, 3, roofL);
    c.set(13, 11, roofL);
    c.set(3, 11, roofL);
  });
  // 21 bubungan atap (baris paling atas)
  tile(21, (c) => {
    drawShingles(c, roofA, roofD, h('#9e4c40'));
    c.rect(0, 0, 16, 2, roofL);
    c.rect(0, 2, 16, 1, roofD);
    c.rect(0, 3, 16, 1, h('#9e4c40'));
  });
  // 22 tepi bawah atap (bayangan di atas tembok)
  tile(22, (c) => {
    drawShingles(c, roofB, roofD, h('#8e4038'));
    c.rect(0, 11, 16, 1, roofD);
    c.rect(0, 12, 16, 2, h('#3a1d1b'));
    c.rect(0, 14, 16, 2, withAlpha(h('#1a1010'), 120));
  });
  // 23 jalan batu (cobblestone)
  tile(23, drawCobble);
  // 24 semak
  tile(24, (c) => {
    c.fill(TP);
    c.ellipse(8, 12, 6.5, 2.5, withAlpha(h('#123018'), 110));
    c.ellipse(8, 9, 6, 4.5, leafD);
    c.ellipse(8, 8, 5.5, 4, leafA);
    c.ellipse(6, 6, 3, 2.5, leafB);
    c.ellipse(11, 8, 2.5, 2, leafB);
    c.set(5, 5, leafC);
    c.set(6, 5, leafC);
    c.set(10, 7, leafC);
    c.set(3, 8, leafB);
    c.set(13, 9, leafD);
  });
  // 25 bunga
  tile(25, (c) => {
    c.fill(TP);
    const fl = h('#f2c14e');
    const wh = h('#f5f7e8');
    const pk = h('#e88a9a');
    const spot = (x: number, y: number, col: RGBA) => {
      c.rect(x, y - 2, 1, 4, leafA);
      c.set(x - 1, y - 3, col);
      c.set(x + 1, y - 3, col);
      c.set(x, y - 4, col);
      c.set(x, y - 2, col);
      c.set(x, y - 3, wh);
    };
    spot(4, 10, fl);
    spot(9, 7, pk);
    spot(12, 12, fl);
    spot(6, 13, wh);
  });
  // 26 batu besar (solid, layer decor)
  tile(26, (c) => {
    c.fill(TP);
    c.ellipse(8, 13, 6, 2, withAlpha(h('#0a140c'), 100));
    c.ellipse(8, 9, 6, 5, stoneD);
    c.ellipse(7, 8, 5, 4, stoneA);
    c.ellipse(5, 6, 2, 1.5, stoneL);
    c.rect(5, 12, 8, 2, stoneD);
    c.set(11, 10, stoneD);
  });
  // 27 batang pohon (layer ground)
  tile(27, (c) => {
    noiseTile(c, floor, floorAlt, speck, 10);
    c.ellipse(8, 13, 6, 2.5, withAlpha(h('#122a14'), 120));
    c.rect(6, 2, 4, 12, trunkA);
    c.rect(6, 2, 1, 12, trunkD);
    c.rect(9, 2, 1, 11, trunkL);
    c.rect(5, 13, 2, 2, trunkA);
    c.rect(9, 13, 2, 2, trunkA);
    c.rect(5, 14, 2, 1, trunkD);
    c.rect(9, 14, 2, 1, trunkD);
  });
  // 28 kanopi bawah pohon
  tile(28, (c) => drawCanopy(c, false, { a: leafA, b: leafB, c: leafC, d: leafD }));
  // 29 kanopi atas pohon
  tile(29, (c) => drawCanopy(c, true, { a: leafA, b: leafB, c: leafC, d: leafD }));
  // 30 rumput tinggi
  tile(30, (c) => {
    c.fill(TP);
    const blades: [number, number, RGBA][] = [
      [2, 9, leafA], [4, 6, leafB], [6, 10, leafA], [8, 5, leafB], [10, 9, leafA], [12, 7, leafB], [14, 10, leafD],
      [3, 12, leafD], [7, 12, leafB], [11, 12, leafD], [5, 13, leafA],
    ];
    for (const [x, top, col] of blades) c.line(x, 15, x + (x % 2 === 0 ? 1 : -1), top, col);
    c.set(4, 12, leafC);
    c.set(8, 12, leafC);
    c.set(12, 13, leafC);
  });
  // 31 pagar kayu (solid)
  tile(31, (c) => {
    c.fill(TP);
    c.rect(0, 6, 16, 3, h('#8a6238'));
    c.rect(0, 6, 16, 1, trunkL);
    c.rect(0, 11, 16, 3, h('#7a5630'));
    c.rect(0, 11, 16, 1, trunkL);
    c.box(2, 3, 3, 13, trunkA, trunkD);
    c.box(11, 3, 3, 13, trunkA, trunkD);
  });
  // 32..35 sumur 2x2 (layer ground, solid)
  {
    const wc = new Canvas(32, 32);
    for (let qy = 0; qy < 2; qy++) {
      for (let qx = 0; qx < 2; qx++) {
        const q = new Canvas(16, 16);
        drawCobble(q);
        wc.blit(q, qx * 16, qy * 16);
      }
    }
    wc.ellipse(16, 19, 13, 6, withAlpha(h('#0a0c10'), 110));
    wc.ellipse(16, 16, 13, 11, stoneD);
    wc.ellipse(16, 15, 12.5, 10.5, stoneA);
    wc.ellipse(16, 16, 9.5, 7.5, stoneD);
    wc.ellipse(16, 15.5, 9, 7, stoneL);
    wc.ellipse(16, 16.5, 7.5, 5.5, h('#1e3346'));
    wc.ellipse(16, 17, 6.5, 4.5, h('#2f5f8a'));
    wc.ellipse(14, 16.5, 3, 1.5, h('#6fb2e0'));
    wc.set(9, 9, stoneL);
    wc.set(10, 8, stoneL);
    tile(32, (c) => c.blit(wc, 0, 0));
    tile(33, (c) => c.blit(wc, -16, 0));
    tile(34, (c) => c.blit(wc, 0, -16));
    tile(35, (c) => c.blit(wc, -16, -16));
  }
  // 36 tiang lampu (solid)
  tile(36, (c) => {
    c.fill(TP);
    c.rect(7, 5, 2, 11, h('#3a3a44'));
    c.rect(5, 14, 6, 2, h('#2a2a32'));
    c.rect(4, 4, 8, 2, h('#3a3a44'));
    c.box(4, 0, 8, 5, h('#f2c14e'), h('#3a3a44'));
    c.rect(5, 1, 6, 2, h('#ffe9a8'));
    c.set(7, 15, h('#5a5a68'));
    c.set(8, 15, h('#5a5a68'));
  });
  // 37 tong kayu (solid)
  tile(37, (c) => {
    c.fill(TP);
    c.ellipse(8, 14, 6, 2, withAlpha(h('#0a0c10'), 90));
    c.box(3, 3, 10, 11, h('#7a5230'), h('#3e2a1a'));
    c.rect(4, 4, 2, 9, h('#9a6a3e'));
    c.rect(3, 6, 10, 1, h('#5a5a68'));
    c.rect(3, 11, 10, 1, h('#5a5a68'));
    c.ellipse(8, 4, 5, 1.5, h('#5e3e22'));
    c.rect(4, 4, 8, 1, h('#8a6238'));
  });
  // 38 peti kayu (solid)
  tile(38, (c) => {
    c.fill(TP);
    c.ellipse(8, 14, 6, 2, withAlpha(h('#0a0c10'), 90));
    c.box(2, 3, 12, 11, h('#8a5a32'), h('#3e2a1a'));
    c.rect(2, 7, 12, 1, h('#5e3c20'));
    c.line(2, 3, 14, 14, h('#5e3c20'));
    c.line(14, 3, 2, 14, h('#5e3c20'));
    c.rect(2, 3, 12, 1, h('#a97242'));
    c.set(7, 7, h('#f2c14e'));
    c.set(8, 7, h('#f2c14e'));
  });
  // 39 tunggul pohon (solid)
  tile(39, (c) => {
    c.fill(TP);
    c.ellipse(8, 13, 6, 2, withAlpha(h('#0a140c'), 100));
    c.box(4, 8, 8, 6, trunkD, h('#2a1c10'));
    c.rect(5, 9, 2, 4, trunkA);
    c.ellipse(8, 8, 4.5, 2.2, h('#a07a4a'));
    c.ellipse(8, 8, 3, 1.4, h('#c9a06a'));
    c.ellipse(8, 8, 1.2, 0.6, h('#8a6238'));
  });
  // 40 jamur
  tile(40, (c) => {
    c.fill(TP);
    c.rect(5, 10, 2, 4, h('#e6dcc8'));
    c.ellipse(6, 9, 3.5, 2.2, h('#c0433a'));
    c.set(5, 8, h('#f5f7e8'));
    c.set(7, 8, h('#f5f7e8'));
    c.rect(11, 12, 1, 3, h('#e6dcc8'));
    c.ellipse(11.5, 11, 2.5, 1.6, h('#d9704a'));
    c.set(11, 11, h('#f5f7e8'));
  });
  // 41 pakis
  tile(41, (c) => {
    c.fill(TP);
    c.line(8, 15, 8, 6, leafA);
    for (let i = 0; i < 4; i++) {
      const y = 12 - i * 2;
      c.line(8, y, 3 + (i % 2 ? 1 : 0), y - 2, leafB);
      c.line(8, y, 13 - (i % 2 ? 1 : 0), y - 2, leafB);
    }
    c.set(8, 5, leafC);
    c.set(7, 7, leafC);
    c.set(9, 8, leafC);
  });
  // 42 kerikil
  tile(42, (c) => {
    c.fill(TP);
    c.ellipse(5, 10, 2.5, 1.8, stoneA);
    c.ellipse(4, 9.5, 1, 0.8, stoneL);
    c.ellipse(11, 8, 2, 1.4, stoneD);
    c.ellipse(9, 13, 1.6, 1.1, stoneA);
  });
  // 43/44 kanopi pohon varian gelap
  tile(43, (c) => drawCanopy(c, false, { a: h('#2c5e3a'), b: h('#3a7a4a'), c: h('#57a062'), d: h('#1b3d28') }));
  tile(44, (c) => drawCanopy(c, true, { a: h('#2c5e3a'), b: h('#3a7a4a'), c: h('#57a062'), d: h('#1b3d28') }));
  // 45/46 pinus
  const pinePal = { a: h('#24503a'), b: h('#326b4a'), c: h('#4a8a5e'), d: h('#163324') };
  tile(45, (c) => drawPine(c, false, pinePal));
  tile(46, (c) => drawPine(c, true, pinePal));
  // 47 bunga biru
  tile(47, (c) => {
    c.fill(TP);
    const bl = h('#6fa8e0');
    const bl2 = h('#a8d0f5');
    const spot = (x: number, y: number) => {
      c.rect(x, y - 2, 1, 4, leafA);
      c.set(x - 1, y - 3, bl);
      c.set(x + 1, y - 3, bl);
      c.set(x, y - 4, bl);
      c.set(x, y - 2, bl);
      c.set(x, y - 3, bl2);
    };
    spot(5, 9);
    spot(10, 12);
    spot(12, 7);
  });
  return sheet;
}

// ---------- atlas packer ----------
interface Frame {
  name: string;
  canvas: Canvas;
  anim?: string;
}

function buildAtlas(frames: Frame[], width = 256): { image: Canvas; json: unknown } {
  let x = 0;
  let y = 0;
  let rowH = 0;
  const placed: { f: Frame; x: number; y: number }[] = [];
  for (const f of frames) {
    if (x + f.canvas.w + 1 > width) {
      x = 0;
      y += rowH + 1;
      rowH = 0;
    }
    placed.push({ f, x, y });
    x += f.canvas.w + 1;
    rowH = Math.max(rowH, f.canvas.h);
  }
  const height = y + rowH;
  const img = new Canvas(width, height);
  const jsonFrames: Record<string, unknown> = {};
  const animations: Record<string, string[]> = {};
  for (const p of placed) {
    img.blit(p.f.canvas, p.x, p.y);
    const w = p.f.canvas.w;
    const hh = p.f.canvas.h;
    jsonFrames[p.f.name] = {
      frame: { x: p.x, y: p.y, w, h: hh },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w, h: hh },
      sourceSize: { w, h: hh },
    };
    if (p.f.anim) {
      (animations[p.f.anim] ??= []).push(p.f.name);
    }
  }
  return {
    image: img,
    json: {
      frames: jsonFrames,
      animations,
      meta: { app: 'atp-gen-assets', version: '1.0', image: '', format: 'RGBA8888', size: { w: width, h: height }, scale: '1' },
    },
  };
}

function writeAtlas(name: string, frames: Frame[]): void {
  const { image, json } = buildAtlas(frames);
  savePng(`${OUT}/${name}.png`, image);
  (json as { meta: { image: string } }).meta.image = `${name.split('/').pop()}.png`;
  writeText(`${OUT}/${name}.json`, JSON.stringify(json, null, 1));
  console.log(`atlas ${name}: ${frames.length} frame, ${image.w}x${image.h}`);
}

// ---------- bangun semua sprite ----------
function genSprites(): void {
  // Regara (default + variasi zirah & senjata)
  const regara: Frame[] = [];
  const dirs: ('down' | 'up' | 'left' | 'right')[] = ['down', 'up', 'left', 'right'];
  const counts: Record<string, number> = { idle: 2, walk: 4, attack: 3, dash: 2, parry: 2 };
  const armors: ArmorVariant[] = ['none', 'leather', 'demon'];
  const weapons: WeaponVariant[] = ['rusty', 'iron', 'warden'];
  for (const dir of dirs) {
    for (const anim of Object.keys(counts)) {
      const n = counts[anim]!;
      for (let i = 0; i < n; i++) {
        // Frame default (kompatibel ke belakang)
        regara.push({
          name: `regara_${anim}_${dir}_${i}`,
          canvas: regaraFrame(anim, dir, i, 'none', 'rusty'),
          anim: `${anim}_${dir}`,
        });
        // Frame variasi armor x senjata
        for (const armor of armors) {
          for (const weapon of weapons) {
            if (armor === 'none' && weapon === 'rusty') continue;
            regara.push({
              name: `regara_${armor}_${weapon}_${anim}_${dir}_${i}`,
              canvas: regaraFrame(anim, dir, i, armor, weapon),
              anim: `${armor}_${weapon}_${anim}_${dir}`,
            });
          }
        }
      }
    }
  }
  writeAtlas('sprites/player', regara);

  // Musuh
  const actors: Frame[] = [];
  for (let i = 0; i < 4; i++) {
    actors.push({ name: `slime_move_${i}`, canvas: slimeFrame(i), anim: 'slime_move' });
    if (i < 2) actors.push({ name: `slime_idle_${i}`, canvas: slimeFrame(i % 2 === 0 ? 0 : 2), anim: 'slime_idle' });
    actors.push({ name: `demon_grunt_move_${i}`, canvas: demonGruntFrame(i), anim: 'demon_grunt_move' });
    if (i < 2) actors.push({ name: `demon_grunt_idle_${i}`, canvas: demonGruntFrame(i), anim: 'demon_grunt_idle' });
    actors.push({ name: `demon_brute_move_${i}`, canvas: demonBruteFrame(i), anim: 'demon_brute_move' });
    actors.push({ name: `demon_flyer_move_${i}`, canvas: demonFlyerFrame(i), anim: 'demon_flyer_move' });
    if (i < 2) actors.push({ name: `demon_flyer_idle_${i}`, canvas: demonFlyerFrame(i), anim: 'demon_flyer_idle' });
    actors.push({ name: `demon_imp_move_${i}`, canvas: demonImpFrame(i), anim: 'demon_imp_move' });
    if (i < 2) actors.push({ name: `demon_imp_idle_${i}`, canvas: demonImpFrame(i), anim: 'demon_imp_idle' });
    actors.push({ name: `demon_golem_move_${i}`, canvas: demonGolemFrame(i), anim: 'demon_golem_move' });
    if (i < 2) actors.push({ name: `demon_golem_idle_${i}`, canvas: demonGolemFrame(i), anim: 'demon_golem_idle' });
    actors.push({ name: `boss_wyvern_move_${i}`, canvas: bossWyvernFrame(i), anim: 'boss_wyvern_move' });
    if (i < 2) actors.push({ name: `boss_wyvern_idle_${i}`, canvas: bossWyvernFrame(i), anim: 'boss_wyvern_idle' });
    if (i < 2) actors.push({ name: `demon_brute_idle_${i}`, canvas: demonBruteFrame(i), anim: 'demon_brute_idle' });
    actors.push({ name: `boss_warden_move_${i}`, canvas: bossFrame(i), anim: 'boss_warden_move' });
    if (i < 2) actors.push({ name: `boss_warden_idle_${i}`, canvas: bossFrame(i % 2 === 0 ? 0 : 1), anim: 'boss_warden_idle' });
  }
  for (const npc of ['guildmaster', 'clerk', 'guard'] as const) {
    for (let i = 0; i < 2; i++) {
      actors.push({ name: `npc_${npc}_idle_${i}`, canvas: npcFrame(npc, i), anim: `npc_${npc}_idle` });
    }
  }
  writeAtlas('sprites/actors', actors);

  // Objek dan ikon
  const objects: Frame[] = [
    { name: 'shadow', canvas: shadowFrame() },
    { name: 'chest_closed', canvas: chestFrame(false) },
    { name: 'chest_open', canvas: chestFrame(true) },
    { name: 'campfire_off', canvas: campfireFrame(false) },
    { name: 'campfire_lit_0', canvas: campfireFrame(true, 0), anim: 'campfire_lit' },
    { name: 'campfire_lit_1', canvas: campfireFrame(true, 1), anim: 'campfire_lit' },
    { name: 'note', canvas: noteFrame() },
    { name: 'portal_0', canvas: portalFrame(0), anim: 'portal' },
    { name: 'portal_1', canvas: portalFrame(1), anim: 'portal' },
    { name: 'pickup_meat', canvas: pickupFrame('meat') },
    { name: 'pickup_cooked', canvas: pickupFrame('cooked') },
    { name: 'pickup_key', canvas: pickupFrame('key') },
    { name: 'pickup_sword', canvas: pickupFrame('sword') },
    { name: 'icon_meat_raw', canvas: iconFrame('meat_raw') },
    { name: 'icon_meat_cooked', canvas: iconFrame('meat_cooked') },
    { name: 'icon_key', canvas: iconFrame('key') },
    { name: 'icon_pouch', canvas: iconFrame('pouch') },
    { name: 'icon_sword_rusty', canvas: iconFrame('sword_rusty') },
    { name: 'icon_sword_iron', canvas: iconFrame('sword_iron') },
    { name: 'icon_sword_warden', canvas: iconFrame('sword_warden') },
    { name: 'icon_armor_leather', canvas: iconFrame('armor_leather') },
    { name: 'icon_armor_plate', canvas: iconFrame('armor_plate') },
  ];
  writeAtlas('sprites/objects', objects);
}

// ---------- audio sintesis ----------
const SR = 22050;

const NOTE_IDX: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
function nfreq(name: string): number {
  const m = /^([A-G]#?)(\d)$/.exec(name)!;
  const midi = 12 * (parseInt(m[2]!, 10) + 1) + NOTE_IDX[m[1]!]!;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

type WaveType = 'square' | 'triangle' | 'saw' | 'noise' | 'sine';

function waveSample(type: WaveType, phase: number, rand: () => number): number {
  const p = phase - Math.floor(phase);
  switch (type) {
    case 'square':
      return p < 0.5 ? 1 : -1;
    case 'triangle':
      return p < 0.5 ? p * 4 - 1 : 3 - p * 4;
    case 'saw':
      return p * 2 - 1;
    case 'noise':
      return rand() * 2 - 1;
    case 'sine':
      return Math.sin(phase * Math.PI * 2);
  }
}

interface MusicNote {
  note: string | null;
  at: number; // beat
  dur: number; // beat
  wave?: WaveType;
  vol?: number;
}

function renderMusic(notes: MusicNote[], beats: number, bpm: number): Float32Array {
  const spb = 60 / bpm;
  const total = Math.ceil(beats * spb * SR);
  const out = new Float32Array(total);
  const rand = rng(7);
  for (const nt of notes) {
    if (!nt.note) continue;
    const freq = nfreq(nt.note);
    const start = Math.floor(nt.at * spb * SR);
    const len = Math.floor(nt.dur * spb * SR);
    const wave = nt.wave ?? 'square';
    const vol = nt.vol ?? 0.12;
    for (let i = 0; i < len && start + i < total; i++) {
      const t = i / SR;
      const env = Math.min(1, i / 80) * Math.min(1, (len - i) / 600) * Math.exp(-t * 1.6);
      out[start + i]! += waveSample(wave, freq * t, rand) * vol * env;
    }
  }
  for (let i = 0; i < total; i++) out[i] = Math.max(-0.9, Math.min(0.9, out[i]!));
  return out;
}

function genMusic(): void {
  // guild: hangat, mayor
  const guild: MusicNote[] = [];
  const melG = ['E5', 'G5', 'A5', 'G5', 'E5', 'D5', 'C5', 'D5', 'E5', 'G5', 'C6', 'B5', 'A5', 'G5', 'E5', 'D5'];
  const bassG = ['C3', 'C3', 'G2', 'G2', 'A2', 'A2', 'F2', 'F2', 'C3', 'C3', 'E3', 'E3', 'F2', 'F2', 'G2', 'G2'];
  for (let b = 0; b < 32; b++) {
    const note = melG[b % melG.length];
    if (note) guild.push({ note, at: b, dur: 1.5, wave: 'square', vol: 0.09 });
    const bn = bassG[b % bassG.length];
    if (bn && b % 2 === 0) guild.push({ note: bn, at: b, dur: 2, wave: 'triangle', vol: 0.16 });
  }
  saveWav(`${OUT}/audio/music/guild.wav`, renderMusic(guild, 32, 112));

  // forest: petualangan ringan
  const forest: MusicNote[] = [];
  const melF = ['A4', 'C5', 'E5', 'D5', 'C5', 'B4', 'A4', 'E4', 'G4', 'B4', 'D5', 'C5', 'B4', 'A4', 'G4', 'E4'];
  const bassF = ['A2', 'A2', 'E2', 'E2', 'F2', 'F2', 'G2', 'G2'];
  for (let b = 0; b < 32; b++) {
    const note = melF[b % melF.length];
    if (note) forest.push({ note, at: b, dur: 0.9, wave: 'triangle', vol: 0.16 });
    if (b % 4 === 0) forest.push({ note: 'E3', at: b, dur: 0.5, wave: 'square', vol: 0.05 });
    if (b % 4 === 2) forest.push({ note: 'B3', at: b, dur: 0.5, wave: 'square', vol: 0.05 });
    if (b % 2 === 0) {
      const bn = bassF[(b / 2) % bassF.length];
      if (bn) forest.push({ note: bn, at: b, dur: 2, wave: 'triangle', vol: 0.15 });
    }
  }
  saveWav(`${OUT}/audio/music/forest.wav`, renderMusic(forest, 32, 124));

  // demon: minor, tegang
  const demon: MusicNote[] = [];
  const melD = ['D4', 'F4', 'A4', 'G#4', 'A4', 'C5', 'A4', 'F4', 'D4', 'F4', 'A#4', 'A4', 'G#4', 'F4', 'E4', 'D4'];
  const bassD = ['D2', 'D2', 'D2', 'C2', 'A#1', 'A#1', 'A1', 'A1'];
  for (let b = 0; b < 32; b++) {
    const note = melD[b % melD.length];
    if (note) demon.push({ note, at: b, dur: 0.8, wave: 'saw', vol: 0.07 });
    const bn = bassD[(b >> 1) % bassD.length];
    if (bn && b % 2 === 0) demon.push({ note: bn, at: b, dur: 2, wave: 'square', vol: 0.09 });
    if (b % 8 === 0) demon.push({ note: null, at: b, dur: 0.4 });
  }
  saveWav(`${OUT}/audio/music/demon.wav`, renderMusic(demon, 32, 104));

  // cave: tenang
  const cave: MusicNote[] = [];
  const melC = ['C4', null, 'E4', null, 'G4', null, 'E4', null, 'A3', null, 'C4', null, 'E4', null, 'D4', null];
  for (let b = 0; b < 32; b++) {
    const note = melC[b % melC.length];
    if (note) cave.push({ note, at: b, dur: 2, wave: 'triangle', vol: 0.14 });
    if (b % 4 === 0) cave.push({ note: b % 8 === 0 ? 'C3' : 'A2', at: b, dur: 4, wave: 'sine', vol: 0.12 });
  }
  saveWav(`${OUT}/audio/music/cave.wav`, renderMusic(cave, 32, 76));
}

function sfxTone(
  dur: number,
  f0: number,
  f1: number,
  wave: WaveType,
  vol: number,
  noiseMix = 0,
): Float32Array {
  const n = Math.floor(dur * SR);
  const out = new Float32Array(n);
  const rand = rng(Math.round(f0));
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const f = f0 + (f1 - f0) * t;
    phase += f / SR;
    const env = Math.min(1, i / 60) * Math.pow(1 - t, 1.5);
    const s = waveSample(wave, phase, rand) * (1 - noiseMix) + waveSample('noise', 0, rand) * noiseMix;
    out[i] = s * vol * env;
  }
  return out;
}

function sfxSeq(notes: [number, number][], vol = 0.2, wave: WaveType = 'square'): Float32Array {
  const total = notes.reduce((a, [, d]) => a + Math.floor(d * SR), 0);
  const out = new Float32Array(total);
  let o = 0;
  for (const [f, d] of notes) {
    const n = Math.floor(d * SR);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const env = Math.min(1, i / 50) * Math.pow(1 - t, 1.2);
      out[o + i]! += waveSample(wave, (f * i) / SR, () => 0) * vol * env;
    }
    o += n;
  }
  return out;
}

function genSfx(): void {
  const sfx: Record<string, Float32Array> = {
    'sfx_attack': sfxTone(0.14, 900, 240, 'noise', 0.22, 0.7),
    'sfx_hit': sfxTone(0.12, 260, 70, 'square', 0.22, 0.3),
    'sfx_parry': sfxTone(0.22, 1500, 700, 'triangle', 0.28, 0.15),
    'sfx_dodge': sfxTone(0.16, 1300, 300, 'noise', 0.2, 0.85),
    'sfx_hurt': sfxTone(0.2, 320, 90, 'saw', 0.22, 0.1),
    'sfx_enemy_die': sfxTone(0.24, 420, 70, 'square', 0.16, 0.2),
    'sfx_pickup': sfxSeq([[660, 0.07], [880, 0.09]], 0.18),
    'sfx_ui': sfxSeq([[440, 0.05]], 0.12),
    'sfx_confirm': sfxSeq([[520, 0.06], [780, 0.09]], 0.16),
    'sfx_error': sfxSeq([[160, 0.08], [120, 0.1]], 0.16),
    'sfx_door': sfxTone(0.3, 220, 90, 'noise', 0.18, 0.5),
    'sfx_cook': sfxTone(0.38, 700, 1400, 'noise', 0.14, 0.8),
    'sfx_eat': sfxTone(0.16, 500, 300, 'noise', 0.14, 0.6),
    'sfx_levelup': sfxSeq([[523, 0.08], [659, 0.08], [784, 0.08], [1046, 0.2]], 0.18),
    'sfx_what': sfxSeq([[220, 0.07], [330, 0.08]], 0.12, 'triangle'),
  };
  for (const [name, data] of Object.entries(sfx)) saveWav(`${OUT}/audio/sfx/${name}.wav`, data);
}

// ---------- main ----------
genSprites();
for (const theme of Object.keys(THEMES)) {
  savePng(`${OUT}/tilesets/${theme}.png`, buildTileset(theme));
  console.log(`tileset ${theme}`);
}
genMusic();
genSfx();
console.log('aset selesai');
