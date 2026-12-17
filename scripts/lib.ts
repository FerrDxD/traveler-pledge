// Library utilitas untuk generator aset: piksel canvas, encoder PNG, dan penulis WAV.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export type RGBA = [number, number, number, number];

export function h(hex: string, a = 255): RGBA {
  const s = hex.replace('#', '');
  return [
    parseInt(s.slice(0, 2), 16),
    parseInt(s.slice(2, 4), 16),
    parseInt(s.slice(4, 6), 16),
    a,
  ];
}
export function withAlpha(c: RGBA, a: number): RGBA {
  return [c[0], c[1], c[2], a];
}
export function shade(c: RGBA, f: number): RGBA {
  const p = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return [p(c[0]), p(c[1]), p(c[2]), c[3]];
}
export function mix(a: RGBA, b: RGBA, t: number): RGBA {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
    Math.round(a[3] + (b[3] - a[3]) * t),
  ];
}

export class Canvas {
  readonly w: number;
  readonly h: number;
  data: Uint8Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
  }

  clone(): Canvas {
    const c = new Canvas(this.w, this.h);
    c.data.set(this.data);
    return c;
  }

  set(x: number, y: number, c: RGBA): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const a = c[3] / 255;
    if (a >= 1) {
      this.data[i] = c[0];
      this.data[i + 1] = c[1];
      this.data[i + 2] = c[2];
      this.data[i + 3] = 255;
    } else if (a > 0) {
      const da = this.data[i + 3]! / 255;
      const oa = a + da * (1 - a);
      this.data[i] = Math.round((c[0] * a + this.data[i]! * da * (1 - a)) / oa);
      this.data[i + 1] = Math.round((c[1] * a + this.data[i + 1]! * da * (1 - a)) / oa);
      this.data[i + 2] = Math.round((c[2] * a + this.data[i + 2]! * da * (1 - a)) / oa);
      this.data[i + 3] = Math.round(oa * 255);
    }
  }

  fill(c: RGBA): void {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.set(x, y, c);
  }

  rect(x: number, y: number, w: number, hh: number, c: RGBA): void {
    for (let yy = y; yy < y + hh; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
  }

  /** Kotak berisi dengan garis tepi 1px. */
  box(x: number, y: number, w: number, hh: number, fill: RGBA, outline?: RGBA): void {
    this.rect(x, y, w, hh, fill);
    if (outline) {
      this.rect(x, y, w, 1, outline);
      this.rect(x, y + hh - 1, w, 1, outline);
      this.rect(x, y, 1, hh, outline);
      this.rect(x + w - 1, y, 1, hh, outline);
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, c: RGBA): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, c: RGBA): void {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let x = x0;
    let y = y0;
    for (let i = 0; i < 200; i++) {
      this.set(x, y, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }

  flippedH(): Canvas {
    const c = new Canvas(this.w, this.h);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const si = (y * this.w + x) * 4;
        const di = (y * this.w + (this.w - 1 - x)) * 4;
        for (let k = 0; k < 4; k++) c.data[di + k] = this.data[si + k]!;
      }
    }
    return c;
  }

  blit(src: Canvas, dx: number, dy: number): void {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const i = (y * src.w + x) * 4;
        const a = src.data[i + 3]!;
        if (a === 0) continue;
        this.set(dx + x, dy + y, [
          src.data[i]!,
          src.data[i + 1]!,
          src.data[i + 2]!,
          a,
        ]);
      }
    }
  }

  /** Salin kanvas ke kanvas ini dengan warna gelap (siluet) sebagai bayangan. */
  silhouette(color: RGBA): Canvas {
    const c = new Canvas(this.w, this.h);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = (y * this.w + x) * 4;
        if (this.data[i + 3]! > 0) {
          c.set(x, y, [color[0], color[1], color[2], Math.round(color[3] * (this.data[i + 3]! / 255))]);
        }
      }
    }
    return c;
  }

  /** Tambahkan garis tepi gelap 1px di sekitar piksel opaque. */
  addOutline(color: RGBA): Canvas {
    const out = this.clone();
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = (y * this.w + x) * 4;
        if (this.data[i + 3]! > 0) continue;
        const n =
          (x > 0 && this.data[(y * this.w + x - 1) * 4 + 3]! > 0) ||
          (x < this.w - 1 && this.data[(y * this.w + x + 1) * 4 + 3]! > 0) ||
          (y > 0 && this.data[((y - 1) * this.w + x) * 4 + 3]! > 0) ||
          (y < this.h - 1 && this.data[((y + 1) * this.w + x) * 4 + 3]! > 0);
        if (n) out.set(x, y, color);
      }
    }
    return out;
  }
}

// ---------- PNG ----------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const len = data.length;
  out[0] = (len >>> 24) & 255;
  out[1] = (len >>> 16) & 255;
  out[2] = (len >>> 8) & 255;
  out[3] = len & 255;
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  out[8 + data.length] = (crc >>> 24) & 255;
  out[9 + data.length] = (crc >>> 16) & 255;
  out[10 + data.length] = (crc >>> 8) & 255;
  out[11 + data.length] = crc & 255;
  return out;
}

export function encodePng(canvas: Canvas): Uint8Array {
  const { w, h: hh, data } = canvas;
  const raw = new Uint8Array((w * 4 + 1) * hh);
  for (let y = 0; y < hh; y++) {
    raw[y * (w * 4 + 1)] = 0;
    raw.set(data.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, hh);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))];
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export function savePng(path: string, canvas: Canvas): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, encodePng(canvas));
}

export function writeText(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

// ---------- WAV ----------

export function saveWav(path: string, samples: Float32Array, sampleRate = 22050): void {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]!));
    buf.writeInt16LE(Math.round(v * 32000), 44 + i * 2);
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buf);
}
