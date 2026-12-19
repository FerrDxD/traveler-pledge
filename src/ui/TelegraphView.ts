// Gambar telegraf serangan musuh dan penanda jendela aman di lapisan efek dunia.
import type { Graphics } from 'pixi.js';
import type { AttackInstance } from '@/combat/AttackInstance';
import type { AttackDef } from '@/content/schema';
import { ENEMY_TELEGRAPH_SPECS, enemyTelegraphSpec } from '@/combat/EnemyAttack';
import type { Rect } from '@/utils/math';
import { COLORS } from './tokens';

export interface TelegraphOwner {
  x: number;
  y: number;
}

const DARK = 0x0b0f0d;
const WHITE = 0xffffff;

function drawDarkOutline(g: Graphics, hb: Rect): void {
  g.rect(hb.x - 1, hb.y - 1, hb.w + 2, hb.h + 2).fill({ color: DARK, alpha: 0.55 });
}

function drawWireRect(g: Graphics, x: number, y: number, w: number, h: number, color: number, alpha: number, width: number): void {
  g.rect(x, y, w, h).stroke({ width, color, alpha });
}

function drawPolyline(
  g: Graphics,
  points: readonly [number, number][],
  color: number,
  alpha: number,
  width: number,
): void {
  const first = points[0];
  if (!first) return;
  g.moveTo(first[0], first[1]);
  for (let i = 1; i < points.length; i++) {
    const p = points[i]!;
    g.lineTo(p[0], p[1]);
  }
  g.stroke({ width, color, alpha });
}

function drawChevron(
  g: Graphics,
  x: number,
  y: number,
  dx: number,
  dy: number,
  px: number,
  py: number,
  size: number,
  color: number,
  alpha: number,
  width: number,
): void {
  const tipX = x + dx * size;
  const tipY = y + dy * size;
  const baseX = x - dx * size * 0.6;
  const baseY = y - dy * size * 0.6;
  drawPolyline(
    g,
    [
      [baseX + px * size * 0.9, baseY + py * size * 0.9],
      [tipX, tipY],
      [baseX - px * size * 0.9, baseY - py * size * 0.9],
    ],
    color,
    alpha,
    width,
  );
}

function drawDashedLine(
  g: Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  dash: number,
  gap: number,
  color: number,
  alpha: number,
  width: number,
): void {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 1) return;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  for (let d = 0; d < len; d += dash + gap) {
    const e = Math.min(len, d + dash);
    g.moveTo(x1 + ux * d, y1 + uy * d).lineTo(x1 + ux * e, y1 + uy * e).stroke({ width, color, alpha });
  }
}

function drawCornerBrackets(g: Graphics, hb: Rect, inset: number, length: number, color: number, alpha: number, width: number): void {
  const left = hb.x + inset;
  const right = hb.x + hb.w - inset;
  const top = hb.y + inset;
  const bottom = hb.y + hb.h - inset;
  drawPolyline(g, [[left, top + length], [left, top], [left + length, top]], color, alpha, width);
  drawPolyline(g, [[right - length, top], [right, top], [right, top + length]], color, alpha, width);
  drawPolyline(g, [[left, bottom - length], [left, bottom], [left + length, bottom]], color, alpha, width);
  drawPolyline(g, [[right - length, bottom], [right, bottom], [right, bottom - length]], color, alpha, width);
}

function drawBasicTelegraph(g: Graphics, hb: Rect, owner: TelegraphOwner | undefined, now: number, dirX: number, dirY: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.025);
  drawDarkOutline(g, hb);
  g.rect(hb.x, hb.y, hb.w, hb.h).fill({ color: ENEMY_TELEGRAPH_SPECS.basic.color, alpha: 0.16 + 0.22 * pulse });
  drawWireRect(g, hb.x, hb.y, hb.w, hb.h, WHITE, 0.85, 1);
  const ox = owner?.x ?? hb.x + hb.w / 2 - dirX * 20;
  const oy = (owner?.y ?? hb.y + hb.h / 2 + 8) - 8;
  g.moveTo(ox, oy).lineTo(hb.x + hb.w / 2, hb.y + hb.h / 2).stroke({ width: 1, color: 0xffb0a0, alpha: 0.55 });
}

function drawSweepTelegraph(g: Graphics, hb: Rect, color: number, now: number, dirX: number, dirY: number): void {
  const cx = hb.x + hb.w / 2;
  const cy = hb.y + hb.h / 2;
  const len = Math.hypot(dirX, dirY) || 1;
  const dx = dirX / len;
  const dy = dirY / len;
  const px = -dy;
  const py = dx;
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.025);
  g.rect(hb.x, hb.y, hb.w, hb.h).fill({ color, alpha: 0.16 + 0.14 * pulse });
  drawWireRect(g, hb.x, hb.y, hb.w, hb.h, WHITE, 0.9, 1);
  const size = Math.max(3, Math.min(5, Math.min(hb.w, hb.h) * 0.16));
  const span = Math.min(hb.w, hb.h) * 0.18;
  drawChevron(g, cx - dx * span, cy - dy * span, dx, dy, px, py, size, WHITE, 0.55 + 0.3 * pulse, 2);
  drawChevron(g, cx + dx * span, cy + dy * span, dx, dy, px, py, size, WHITE, 0.75 + 0.25 * pulse, 2);
  // garis tebal di sisi depan menegaskan arah tebasan
  const frontX = cx + dx * (Math.min(hb.w, hb.h) * 0.34);
  const frontY = cy + dy * (Math.min(hb.w, hb.h) * 0.34);
  const edge = Math.min(hb.w, hb.h) * 0.28;
  g.moveTo(frontX + px * edge, frontY + py * edge)
    .lineTo(frontX - px * edge, frontY - py * edge)
    .stroke({ width: 2, color, alpha: 0.75 });
}

function drawSlamTelegraph(g: Graphics, hb: Rect, color: number, now: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.025);
  g.rect(hb.x, hb.y, hb.w, hb.h).fill({ color, alpha: 0.18 + 0.14 * pulse });
  drawWireRect(g, hb.x, hb.y, hb.w, hb.h, WHITE, 0.95, 2);
  const inset = Math.max(4, Math.min(hb.w, hb.h) * 0.22);
  drawWireRect(g, hb.x + inset, hb.y + inset, hb.w - inset * 2, hb.h - inset * 2, WHITE, 0.7, 1);
  const l = hb.x + inset;
  const r = hb.x + hb.w - inset;
  const t = hb.y + inset;
  const b = hb.y + hb.h - inset;
  g.moveTo(l, t).lineTo(r, b).stroke({ width: 2, color: WHITE, alpha: 0.6 + 0.25 * pulse });
  g.moveTo(r, t).lineTo(l, b).stroke({ width: 2, color: WHITE, alpha: 0.6 + 0.25 * pulse });
  const cx = hb.x + hb.w / 2;
  const cy = hb.y + hb.h / 2;
  g.rect(cx - 2, cy - 2, 4, 4).fill({ color: WHITE, alpha: 0.85 });
}

function drawLungeTelegraph(
  g: Graphics,
  hb: Rect,
  color: number,
  now: number,
  owner: TelegraphOwner | undefined,
  dirX: number,
  dirY: number,
): void {
  const cx = hb.x + hb.w / 2;
  const cy = hb.y + hb.h / 2;
  const len = Math.hypot(dirX, dirY) || 1;
  const dx = dirX / len;
  const dy = dirY / len;
  const px = -dy;
  const py = dx;
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.025);
  const ox = owner?.x ?? cx - dx * 52;
  const oy = (owner?.y ?? cy + 8) - 8;
  const startX = ox + dx * 12;
  const startY = oy + dy * 12;
  const endX = cx - dx * 4;
  const endY = cy - dy * 4;
  const rail = Math.max(3, Math.min(hb.w, hb.h) / 2 - 3);
  for (const side of [-1, 1]) {
    const sx = startX + px * rail * side;
    const sy = startY + py * rail * side;
    const ex = endX + px * rail * side;
    const ey = endY + py * rail * side;
    drawDashedLine(g, sx, sy, ex, ey, 5, 3, DARK, 0.5, 3);
    drawDashedLine(g, sx, sy, ex, ey, 5, 3, color, 0.85, 1);
  }
  const lane = Math.hypot(endX - startX, endY - startY);
  for (const f of [0.42, 0.78]) {
    drawChevron(g, startX + dx * lane * f, startY + dy * lane * f, dx, dy, px, py, 4, WHITE, 0.55 + 0.3 * pulse, 1);
  }
  g.rect(hb.x, hb.y, hb.w, hb.h).fill({ color, alpha: 0.2 + 0.14 * pulse });
  drawWireRect(g, hb.x, hb.y, hb.w, hb.h, WHITE, 0.95, 2);
  const size = Math.max(4, Math.min(hb.w, hb.h) * 0.22);
  drawChevron(g, cx - dx * 2, cy - dy * 2, dx, dy, px, py, size, WHITE, 0.85, 2);
}

function drawNovaTelegraph(g: Graphics, hb: Rect, color: number, now: number, progress: number): void {
  const cx = hb.x + hb.w / 2;
  const cy = hb.y + hb.h / 2;
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.025);
  const half = Math.min(hb.w, hb.h) / 2;
  g.rect(hb.x, hb.y, hb.w, hb.h).fill({ color, alpha: 0.14 + 0.13 * pulse });
  drawWireRect(g, hb.x, hb.y, hb.w, hb.h, WHITE, 0.9, 1);
  drawCornerBrackets(g, hb, 3, 8, WHITE, 0.95, 2);
  g.circle(cx, cy, Math.max(6, half - 7)).stroke({ width: 1, color: WHITE, alpha: 0.55 });
  const ringR = Math.max(5, half * (0.35 + 0.5 * progress));
  g.circle(cx, cy, ringR).stroke({ width: 2, color: WHITE, alpha: 0.65 + 0.3 * pulse });
  g.circle(cx, cy, Math.max(3, ringR * 0.45)).stroke({ width: 1, color, alpha: 0.85 });
}

function drawEruptionTelegraph(g: Graphics, hb: Rect, color: number, now: number, progress: number): void {
  const cx = hb.x + hb.w / 2;
  const cy = hb.y + hb.h / 2;
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.025);
  g.rect(hb.x, hb.y, hb.w, hb.h).fill({ color, alpha: 0.18 + 0.14 * pulse });
  drawWireRect(g, hb.x, hb.y, hb.w, hb.h, WHITE, 0.9, 1);
  const inset = 3;
  const diamond: [number, number][] = [
    [cx, hb.y + inset],
    [hb.x + hb.w - inset, cy],
    [cx, hb.y + hb.h - inset],
    [hb.x + inset, cy],
    [cx, hb.y + inset],
  ];
  drawPolyline(g, diamond, WHITE, 0.85, 1);
  g.moveTo(hb.x + inset, cy).lineTo(hb.x + hb.w - inset, cy).stroke({ width: 1, color: WHITE, alpha: 0.55 });
  g.moveTo(cx, hb.y + inset).lineTo(cx, hb.y + hb.h - inset).stroke({ width: 1, color: WHITE, alpha: 0.55 });
  const maxInset = Math.max(4, Math.min(hb.w, hb.h) / 2 - 4);
  const shrinkInset = 4 + progress * maxInset * 0.75;
  const size = Math.max(4, Math.min(hb.w, hb.h) - shrinkInset * 2);
  drawWireRect(g, cx - size / 2, cy - size / 2, size, size, WHITE, 0.65 + 0.3 * pulse, 2);
  g.rect(cx - 2, cy - 2, 4, 4).fill({ color: WHITE, alpha: 0.9 });
}

function drawActiveTelegraph(g: Graphics, hb: Rect, color: number): void {
  drawDarkOutline(g, hb);
  g.rect(hb.x, hb.y, hb.w, hb.h).fill({ color, alpha: 0.5 });
  g.rect(hb.x, hb.y, hb.w, hb.h).fill({ color: WHITE, alpha: 0.24 });
  drawWireRect(g, hb.x, hb.y, hb.w, hb.h, WHITE, 0.98, 2);
}

/** Gambar telegraf windup atau kotak aktif yang terkunci pada hitbox serangan. */
export function drawEnemyAttackTelegraph(
  g: Graphics,
  a: AttackInstance,
  def: AttackDef,
  owner: TelegraphOwner | undefined,
  now: number,
): void {
  if (a.phase === 'active') {
    drawActiveTelegraph(g, a.hitbox, enemyTelegraphSpec(def).color);
    return;
  }
  if (a.phase !== 'windup') return;

  const spec = enemyTelegraphSpec(def);
  if (spec.pattern === 'box') {
    drawBasicTelegraph(g, a.hitbox, owner, now, a.dirX, a.dirY);
    return;
  }

  const progress = Math.max(0, Math.min(1, (now - a.startedAtMs) / Math.max(1, def.windupMs)));
  drawDarkOutline(g, a.hitbox);
  switch (spec.pattern) {
    case 'chevron':
      drawSweepTelegraph(g, a.hitbox, spec.color, now, a.dirX, a.dirY);
      break;
    case 'impact':
      drawSlamTelegraph(g, a.hitbox, spec.color, now);
      break;
    case 'lane':
      drawLungeTelegraph(g, a.hitbox, spec.color, now, owner, a.dirX, a.dirY);
      break;
    case 'ring':
      drawNovaTelegraph(g, a.hitbox, spec.color, now, progress);
      break;
    case 'reticle':
      drawEruptionTelegraph(g, a.hitbox, spec.color, now, progress);
      break;
  }
}

/** Cincin hijau + tanda sudut di sekitar musuh saat jendela aman (recovery + jeda) terbuka. */
export function drawEnemySafeWindow(g: Graphics, x: number, y: number, radius: number, now: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.02);
  const cx = x;
  const cy = y - 6;
  g.circle(cx, cy, radius + 1).stroke({ width: 4, color: DARK, alpha: 0.55 });
  g.circle(cx, cy, radius).stroke({ width: 2, color: COLORS.ok, alpha: 0.65 + 0.3 * pulse });
  g.circle(cx, cy, Math.max(2, radius - 4)).stroke({ width: 1, color: WHITE, alpha: 0.3 + 0.25 * pulse });
  const inner = radius - 2;
  const outer = radius + 4;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      g.moveTo(cx + sx * inner, cy + sy * inner)
        .lineTo(cx + sx * outer, cy + sy * outer)
        .stroke({ width: 2, color: COLORS.ok, alpha: 0.85 });
    }
  }
}
