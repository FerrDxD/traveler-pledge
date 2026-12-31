// Generator peta Tiled (.tmj) untuk 5 area MVP.
// Jalankan: bun run scripts/gen-maps.ts
import { writeText } from './lib';

const W = 60;
const H = 34;
const TILE = 16;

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

interface TiledObj {
  id: number;
  name: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  visible: boolean;
  properties: { name: string; type: string; value: string | number | boolean }[];
}

class MapBuilder {
  ground: number[] = new Array(W * H).fill(0);
  decor: number[] = new Array(W * H).fill(-1);
  collision: number[] = new Array(W * H).fill(0);
  above: number[] = new Array(W * H).fill(-1);
  objects: TiledObj[] = [];
  nextId = 1;
  theme: string;
  rnd: () => number;

  constructor(theme: string, seed: number) {
    this.theme = theme;
    this.rnd = rng(seed);
    // isi lantai acak antara 0 dan 1
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        this.ground[y * W + x] = this.rnd() < 0.16 ? 1 : 0;
      }
    }
  }
  idx(x: number, y: number) {
    return y * W + x;
  }
  inb(x: number, y: number) {
    return x >= 0 && y >= 0 && x < W && y < H;
  }
  tile(layer: 'ground' | 'decor' | 'above', x: number, y: number, t: number) {
    if (!this.inb(x, y)) return;
    this[layer][this.idx(x, y)] = t;
  }
  fill(layer: 'ground' | 'decor' | 'above' | 'collision', x: number, y: number, w: number, h: number, v: number) {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        if (!this.inb(xx, yy)) continue;
        this[layer][this.idx(xx, yy)] = v;
      }
    }
  }
  border(wallTile = 2, aboveTile: number | null = null) {
    for (let x = 0; x < W; x++) {
      this.collision[this.idx(x, 0)] = 1;
      this.collision[this.idx(x, H - 1)] = 1;
      this.ground[this.idx(x, 0)] = wallTile;
      this.ground[this.idx(x, H - 1)] = wallTile;
      if (aboveTile !== null) {
        this.tile('above', x, 0, aboveTile);
        this.tile('above', x, 1, aboveTile);
      }
    }
    for (let y = 0; y < H; y++) {
      this.collision[this.idx(0, y)] = 1;
      this.collision[this.idx(W - 1, y)] = 1;
      this.ground[this.idx(0, y)] = wallTile;
      this.ground[this.idx(W - 1, y)] = wallTile;
    }
  }
  clearCollision(x: number, y: number) {
    this.collision[this.idx(x, y)] = 0;
  }
  /** Dinding persegi solid (render + collision). */
  wallRect(x: number, y: number, w: number, h: number, tile = 2) {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        if (!this.inb(xx, yy)) continue;
        this.ground[this.idx(xx, yy)] = tile;
        this.decor[this.idx(xx, yy)] = -1;
        this.collision[this.idx(xx, yy)] = 1;
      }
    }
  }
  /** Pohon: batang solid di ground, kanopi 2 tile (bawah+atas) di layer above. */
  tree(x: number, y: number, variant: 'normal' | 'alt' | 'pine' = 'normal') {
    if (!this.inb(x, y) || !this.inb(x, y - 1) || !this.inb(x, y - 2)) return;
    const i = this.idx(x, y);
    this.collision[i] = 1;
    this.ground[i] = 27;
    this.decor[i] = -1;
    const bottom = variant === 'alt' ? 43 : variant === 'pine' ? 45 : 28;
    const top = variant === 'alt' ? 44 : variant === 'pine' ? 46 : 29;
    this.above[this.idx(x, y - 1)] = bottom;
    this.above[this.idx(x, y - 2)] = top;
  }
  /** Satu tile properti di layer decor. solid=true menambah collision. */
  prop(x: number, y: number, tile: number, solid = false) {
    if (!this.inb(x, y)) return;
    const i = this.idx(x, y);
    if (this.collision[i] === 1 || this.decor[i] !== -1 || this.above[i] !== -1) return;
    this.decor[i] = tile;
    if (solid) this.collision[i] = 1;
  }
  /** Jalan batu kota (cobblestone) yang tidak menimpa dinding. */
  cobble(x: number, y: number, w: number, h: number) {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        if (!this.inb(xx, yy)) continue;
        const i = this.idx(xx, yy);
        if (this.collision[i] === 1) continue;
        this.ground[i] = 23;
        this.decor[i] = -1;
      }
    }
  }
  /** Rumah kota: 6 baris (bubungan, genteng, tepi atap, 3 baris tembok dengan jendela & pintu). */
  house(x: number, y: number, w: number): void {
    const h = 6;
    const doorX = x + Math.floor((w - 1) / 2);
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const tx = x + xx;
        const ty = y + yy;
        if (!this.inb(tx, ty)) continue;
        const i = this.idx(tx, ty);
        let t = 16;
        if (yy === 0) t = 21;
        else if (yy === 1) t = (xx + y) % 2 === 0 ? 19 : 20;
        else if (yy === 2) t = 22;
        else if (yy === 4 && (xx === 1 || xx === w - 2)) t = 17;
        else if (yy === 5 && tx === doorX) t = 18;
        this.ground[i] = t;
        this.decor[i] = -1;
        this.collision[i] = 1;
      }
    }
    // buka belakang rumah (tile y+6) agar bisa dilewati
    for (let xx = 0; xx < w; xx++) {
      const tx = x + xx;
      const ty = y + h; // y + 6
      if (!this.inb(tx, ty)) continue;
      const i = this.idx(tx, ty);
      this.collision[i] = 0; // buka collision
      // jangan ubah ground/decor, tetap jalan
    }
  }

  /** Varian rumah 6 baris dengan material dinding tertentu + cerobong bata di baris genteng. */
  houseMat(x: number, y: number, w: number, wall: number): void {
    const h = 6;
    const doorX = x + Math.floor((w - 1) / 2);
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const tx = x + xx;
        const ty = y + yy;
        if (!this.inb(tx, ty)) continue;
        const i = this.idx(tx, ty);
        let t = wall;
        if (yy === 0) t = 21;
        else if (yy === 1) t = xx === w - 2 ? 2 : (xx + y) % 2 === 0 ? 19 : 20; // cerobong bata di genteng
        else if (yy === 2) t = 22;
        else if (yy === 4 && (xx === 1 || xx === w - 2)) t = 17;
        else if (yy === 5 && tx === doorX) t = 18;
        this.ground[i] = t;
        this.decor[i] = -1;
        this.collision[i] = 1;
      }
    }
    for (let xx = 0; xx < w; xx++) {
      const tx = x + xx;
      const ty = y + h;
      if (!this.inb(tx, ty)) continue;
      this.collision[this.idx(tx, ty)] = 0;
    }
  }
  houseStone(x: number, y: number, w: number): void {
    this.houseMat(x, y, w, 10);
  }
  houseWood(x: number, y: number, w: number): void {
    this.houseMat(x, y, w, 11);
  }

  /** Rumah tinggi 8 baris: dua lantai jendela, pintu di baris terbawah. */
  houseTall(x: number, y: number, w: number): void {
    const h = 8;
    const doorX = x + Math.floor((w - 1) / 2);
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const tx = x + xx;
        const ty = y + yy;
        if (!this.inb(tx, ty)) continue;
        const i = this.idx(tx, ty);
        let t = 16;
        if (yy === 0) t = 21;
        else if (yy === 1) t = xx === w - 2 ? 2 : (xx + y) % 2 === 0 ? 19 : 20;
        else if (yy === 2) t = 22;
        else if ((yy === 4 || yy === 6) && (xx === 1 || xx === w - 2)) t = 17;
        else if (yy === h - 1 && tx === doorX) t = 18;
        else if (yy === h - 1 && Math.abs(tx - doorX) === 1) t = 17;
        this.ground[i] = t;
        this.decor[i] = -1;
        this.collision[i] = 1;
      }
    }
    for (let xx = 0; xx < w; xx++) {
      const tx = x + xx;
      const ty = y + h;
      if (!this.inb(tx, ty)) continue;
      this.collision[this.idx(tx, ty)] = 0;
    }
  }

  /** Toko / warung kecil: 5 baris, counter di depan, jendela menunjukkan barang. */
  toko(x: number, y: number, w: number): void {
    const h = 5;
    const doorX = x + Math.floor((w - 1) / 2);
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const tx = x + xx;
        const ty = y + yy;
        if (!this.inb(tx, ty)) continue;
        const i = this.idx(tx, ty);
        let t = 16; // tembok toko (plaster kota, sama seperti house)
        if (yy === 0) t = 21; // bubungan atap
        else if (yy === 1) t = (xx + y) % 2 === 0 ? 19 : 20; // genteng
        else if (yy === 2) t = 22; // tepi bawah atap
        else if (yy === h - 2 && (xx === 1 || xx === w - 2)) t = 17; // jendela baris atas
        else if (yy === h - 1 && tx === doorX) t = 18; // pintu
        else if (yy === h - 1 && Math.abs(tx - doorX) === 1) t = 17; // jendela samping pintu
        this.ground[i] = t;
        this.decor[i] = -1;
        this.collision[i] = 1;
      }
    }
    // buka belakang toko (tile y+h) agar bisa dilewati
    for (let xx = 0; xx < w; xx++) {
      const tx = x + xx;
      const ty = y + h;
      if (!this.inb(tx, ty)) continue;
      this.collision[this.idx(tx, ty)] = 0;
    }
    // buka pintu (tile depan, y+h-1) agar pemain bisa masuk
    for (let xx = 0; xx < w; xx++) {
      const tx = x + xx;
      const ty = y + h - 1;
      if (!this.inb(tx, ty)) continue;
      const i = this.idx(tx, ty);
      if (this.ground[i] === 18) {
        this.collision[i] = 0;
      }
    }
  }

  /** Bangunan adat / balai desa: 5 baris dengan pilar dan atap melari. */
  bangunanAdat(x: number, y: number, w: number): void {
    const h = 5;
    const doorX = x + Math.floor((w - 1) / 2);
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const tx = x + xx;
        const ty = y + yy;
        if (!this.inb(tx, ty)) continue;
        const i = this.idx(tx, ty);
        // balai desa: dinding kayu (tile 11) + pilar batu (tile 10) di tepi, atap seperti rumah kota
        let t = 11; // dinding kayu
        if (yy === 0) t = 21; // bubungan atap
        else if (yy === 1) t = (xx + y) % 2 === 0 ? 19 : 20; // genteng
        else if (yy === 2) t = 22; // tepi bawah atap
        else if (yy >= 3 && (xx === 0 || xx === w - 1)) t = 10; // pilar batu tepi
        else if (yy === h - 1 && tx === doorX) t = 18; // pintu
        this.ground[i] = t;
        this.decor[i] = -1;
        this.collision[i] = 1;
      }
    }
    // buka belakang bangunan adat (tile y+h) agar bisa dilewati
    for (let xx = 0; xx < w; xx++) {
      const tx = x + xx;
      const ty = y + h;
      if (!this.inb(tx, ty)) continue;
      this.collision[this.idx(tx, ty)] = 0;
    }
    // buka pintu (tile depan, y+h-1) agar pemain bisa masuk
    for (let xx = 0; xx < w; xx++) {
      const tx = x + xx;
      const ty = y + h - 1;
      if (!this.inb(tx, ty)) continue;
      const i = this.idx(tx, ty);
      if (this.ground[i] === 18) {
        this.collision[i] = 0;
      }
    }
  }

  /** Kandang biri-biri: petak dikelilingi pagar (dinding rendah), ada , penghalang pagar di giliran. */
  kandang(x: number, y: number, w: number, h: number): void {
    // pagar sisi luar (dinding 1 tile tebal)
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        if (xx === x || xx === x + w - 1 || yy === y || yy === y + h - 1) {
          if (!this.inb(xx, yy)) continue;
          const i = this.idx(xx, yy);
          this.ground[i] = 31; // pagar kayu (tile 31 di tileset guild)
          this.decor[i] = -1;
          this.collision[i] = 1;
        }
      }
    }
    // lantai dalam kandang (tanah)
    for (let yy = y + 1; yy < y + h - 1; yy++) {
      for (let xx = x + 1; xx < x + w - 1; xx++) {
        if (!this.inb(xx, yy)) continue;
        const i = this.idx(xx, yy);
        this.ground[i] = 5; // tanah / rumput dalam
        this.decor[i] = -1;
        this.collision[i] = 0;
      }
    }
    // pintu kandang di tengah salah satu sisi (buka pagar)
    const doorSideX = x + Math.floor(w / 2);
    const doorSideY = y;
    if (this.inb(doorSideX, doorSideY)) {
      const i = this.idx(doorSideX, doorSideY);
      this.ground[i] = 5; // buka pagar jadi tanah
      this.collision[i] = 0;
    }
  }
  path(x: number, y: number, w: number, h: number) {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        if (!this.inb(xx, yy)) continue;
        const i = this.idx(xx, yy);
        if (this.collision[i] === 1) continue;
        this.ground[i] = this.rnd() < 0.3 ? 6 : 5;
        this.decor[i] = -1;
      }
    }
  }
  hazard(x: number, y: number, w: number, h: number) {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        if (!this.inb(xx, yy)) continue;
        this.ground[this.idx(xx, yy)] = 8;
        this.decor[this.idx(xx, yy)] = -1;
        this.collision[this.idx(xx, yy)] = 1;
      }
    }
  }
  scatterDecor(count: number, tile = 9, avoid?: (x: number, y: number) => boolean) {
    let placed = 0;
    for (let k = 0; k < count * 25 && placed < count; k++) {
      const x = 2 + Math.floor(this.rnd() * (W - 4));
      const y = 2 + Math.floor(this.rnd() * (H - 4));
      const i = this.idx(x, y);
      if (this.collision[i] === 1) continue;
      const g = this.ground[i];
      if (g === 8 || g === 5 || g === 6 || g === 23) continue;
      if (this.decor[i] !== -1 || this.above[i] !== -1) continue;
      if (avoid && avoid(x, y)) continue;
      this.decor[i] = tile;
      placed++;
    }
  }
  obj(
    type: string,
    tx: number,
    ty: number,
    props: Record<string, string | number | boolean> = {},
    name = '',
    w = 16,
    h = 16,
  ): TiledObj {
    const o: TiledObj = {
      id: this.nextId++,
      name,
      type,
      x: tx * TILE + TILE / 2 - w / 2,
      y: ty * TILE + TILE - h,
      width: w,
      height: h,
      rotation: 0,
      visible: true,
      properties: Object.entries(props).map(([k, v]) => ({
        name: k,
        type: typeof v === 'number' ? 'int' : typeof v === 'boolean' ? 'bool' : 'string',
        value: v,
      })),
    };
    this.objects.push(o);
    return o;
  }
  toTmj(): unknown {
    const tileLayer = (name: string, data: number[], visible = true) => ({
      id: name,
      name,
      type: 'tilelayer',
      width: W,
      height: H,
      data: data.map((v) => v + 1), // -1 (kosong) menjadi 0
      visible,
      opacity: 1,
      x: 0,
      y: 0,
    });
    // collision layer bukan tileset: 0/1 saja, tanpa +1. Bangun manual.
    const collisionLayer = {
      id: 'collision',
      name: 'collision',
      type: 'tilelayer',
      width: W,
      height: H,
      data: this.collision.map((v) => v),
      visible: false,
      opacity: 1,
      x: 0,
      y: 0,
    };
    const groundLayer = tileLayer('ground', this.ground);
    // decor/above memakai data mentah: 0 = kosong, selain itu +1
    const decorLayer = { ...tileLayer('decor', this.decor), data: this.decor.map((v) => (v < 0 ? 0 : v + 1)) };
    const aboveLayer = { ...tileLayer('above', this.above), data: this.above.map((v) => (v < 0 ? 0 : v + 1)) };
    return {
      compressionlevel: -1,
      height: H,
      infinite: false,
      layers: [groundLayer, decorLayer, collisionLayer, aboveLayer, {
        id: 'objects',
        name: 'objects',
        type: 'objectgroup',
        draworder: 'topdown',
        objects: this.objects,
        visible: true,
        opacity: 1,
        x: 0,
        y: 0,
      }],
      nextlayerid: 6,
      nextobjectid: this.nextId,
      orientation: 'orthogonal',
      renderorder: 'right-down',
      tiledversion: '1.11.0',
      tileheight: TILE,
      tilewidth: TILE,
      tilesets: [{
        firstgid: 1,
        name: 'tiles',
        image: `../tilesets/${this.theme}.png`,
        imagewidth: 768,
        imageheight: 16,
        tilewidth: TILE,
        tileheight: TILE,
        tilecount: 48,
        columns: 48,
        margin: 0,
        spacing: 0,
      }],
      type: 'map',
      version: '1.10',
      width: W,
      tiledversion_note: 'dihasilkan scripts/gen-maps.ts',
    };
  }
}

// ================= GUILD =================
function buildGuild(): MapBuilder {
  const m = new MapBuilder('guild', 11);
  // lantai dasar kota rata (tile 0); struktur visual datang dari jalan cobble, bukan tambalan tanah
  m.fill('ground', 1, 1, W - 2, H - 2, 0);
  m.border(2);
  // jalan kota: dua jalan timur-barat + tiga gang utara-selatan, semua cobble seragam
  m.cobble(2, 16, 57, 2); // EW1 (y16-17)
  m.cobble(2, 25, 57, 2); // EW2 (y25-26)
  m.cobble(15, 5, 2, 27); // gang barat (x15-16, y5-31)
  m.cobble(30, 5, 2, 27); // gang tengah (x30-31, y5-31)
  m.cobble(45, 5, 2, 27); // gang timur (x45-46, y5-31)

  // lapangan di depan aula (x23-37, y10-15)
  m.cobble(23, 10, 15, 6);
  // Aula guild: balai utama x21-39, y1-9 — interior berongga, bisa dimasuki lewat pintu (30,9)
  m.wallRect(21, 1, 19, 9, 16);
  for (let x = 21; x <= 39; x++) {
    m.tile('ground', x, 1, 21);
    m.tile('ground', x, 2, (x + 1) % 2 === 0 ? 19 : 20);
    m.tile('ground', x, 3, 22);
  }
  for (let y = 4; y <= 8; y++) {
    m.tile('ground', 21, y, 10);
    m.tile('ground', 39, y, 10);
  }
  m.tile('ground', 21, 9, 10);
  m.tile('ground', 39, 9, 10);
  for (const wx of [23, 26, 34, 37]) m.tile('ground', wx, 9, 17);
  m.tile('ground', 30, 9, 18);
  m.fill('ground', 22, 4, 17, 5, 11);
  m.fill('collision', 22, 4, 17, 5, 0);
  m.wallRect(24, 6, 1, 1, 10);
  m.wallRect(35, 6, 1, 1, 10);
  m.clearCollision(30, 9);
  // sumur 2x2 di lapangan, timur gang tengah
  m.wallRect(34, 12, 1, 1, 32);
  m.wallRect(35, 12, 1, 1, 33);
  m.wallRect(34, 13, 1, 1, 34);
  m.wallRect(35, 13, 1, 1, 35);

  // baris utara (pintu menghadap EW1 di y16-17). Blok tengah = aula + lapangan.
  m.house(4, 8, 7); // barat-atas, pintu (7,13)
  m.houseStone(11, 8, 4); // cottage batu barat-atas, pintu (12,13)
  m.toko(37, 8, 4); // warung di tepi timur lapangan, pintu (38,12)
  m.houseTall(41, 8, 4); // rumah tinggi timur-lapangan, pintu (42,15)
  m.house(48, 8, 7); // timur-atas, pintu (51,13)
  m.houseWood(55, 8, 3); // rumah kayu kecil timur, pintu (56,13)

  // baris tengah (y18-23, pintu di y23 menghadap EW2)
  m.bangunanAdat(3, 18, 5); // balai desa barat, pintu (5,22)
  m.house(9, 18, 6); // barat-tengah, pintu (11,23)
  m.houseStone(18, 18, 7); // tengah-barat (batu), pintu (21,23)
  m.house(25, 18, 5); // tengah, pintu (27,23)
  m.houseWood(32, 18, 6); // tengah-timur (kayu), pintu (34,23)
  m.house(39, 18, 6); // tengah-timur, pintu (41,23)
  m.house(47, 18, 7); // timur-tengah, pintu (50,23)

  // kandang biri-biri di band selatan-barat (x18-25, y27-31), pintu atas tengah (22,27)
  m.kandang(18, 27, 8, 5);

  // rumah band selatan: orientasi normal seperti rumah lain (atap di atas, fasad+pintu di baris bawah y32)
  m.houseStone(2, 27, 6); // barat-selatan (batu), pintu (4,32)
  m.houseWood(8, 27, 7); // barat-selatan (kayu), pintu (11,32)
  m.house(26, 27, 4); // tengah-selatan kecil, pintu (27,32)
  m.houseStone(33, 27, 7); // tengah-selatan (batu), pintu (36,32)
  m.houseWood(40, 27, 5); // tengah-selatan (kayu), pintu (42,32)
  m.house(55, 27, 4); // gubuk timur-selatan, pintu (56,32)

  // gudang batu di band selatan-timur (x48-54, y27-31), pintu fasad (51,31)
  m.wallRect(48, 27, 7, 5, 10);
  for (let x = 48; x <= 54; x++) {
    m.tile('ground', x, 27, 21);
    m.tile('ground', x, 28, (x - 48) % 2 === 0 ? 19 : 20);
  }
  const gudangFacade = [10, 16, 17, 18, 17, 16, 10];
  gudangFacade.forEach((t, i) => m.tile('ground', 48 + i, 31, t));
  m.tile('ground', 51, 29, 5);
  m.tile('ground', 51, 30, 5);
  m.clearCollision(51, 29);
  m.clearCollision(51, 30);
  m.clearCollision(51, 31);

  // pohon taman di sela-sela bangunan (kanopi tidak menabrak bangunan/jalan)
  m.tree(2, 14);
  m.tree(58, 14);
  m.tree(38, 24);
  m.tree(17, 31);
  m.tree(32, 31);

  // lampu berpasangan di sudut lapangan dan persimpangan jalan
  for (const [lx, ly] of [
    [24, 10], [36, 10], [24, 14], [36, 14],
    [29, 15], [32, 15],
    [29, 24], [32, 24],
    [47, 15],
    [14, 24], [17, 24],
  ] as const) m.prop(lx, ly, 36, true);

  // tong & peti berkelompok menempel dinding, bukan sendirian di tengah lapangan
  m.prop(3, 9, 37, true);
  m.prop(3, 10, 37, true);
  m.prop(47, 29, 37, true);
  m.prop(47, 30, 37, true);
  m.prop(19, 30, 37, true);
  m.prop(17, 27, 38, true);
  m.prop(17, 32, 37, true);
  m.prop(40, 13, 38, true);
  m.prop(53, 32, 38, true);
  m.prop(54, 32, 38, true);

  // petak bunga di taman (non-solid, berkelompok)
  const beds: [number, number][] = [
    [2, 8], [2, 9], [3, 11],
    [58, 8], [58, 10], [58, 11],
    [38, 20], [38, 21], [33, 24], [35, 24],
    [17, 28],
    [32, 28],
    [23, 11], [23, 12], [36, 11], [25, 13],
  ];
  for (const [bx, by] of beds) m.prop(bx, by, 9, false);

  // pintu keluar kanan (ke forest) menyatu dengan EW1
  for (const [px, py] of [[57, 16], [58, 16], [57, 17], [58, 17]] as const) {
    m.tile('ground', px, py, 23);
    m.clearCollision(px, py);
  }
  m.obj('door', 58, 16, { toArea: 'forest', toSpawn: 'from_guild' }, 'door_guild_forest');

  // objek pintu bangunan khusus (di tile depan pintu, mengikuti pola sebelumnya)
  m.obj('door', 38, 13, { toArea: 'guild_inside' }, 'door_toko');
  m.obj('door', 5, 23, { toArea: 'guild_balai' }, 'door_bangunan_adat');

  // spawn & npc
  m.obj('spawn', 30, 31, { id: 'start' }, 'spawn_start');
  m.obj('spawn', 55, 16, { id: 'from_forest' }, 'spawn_from_forest');
  m.obj('npc', 30, 7, { npcId: 'guildmaster', dialogId: 'dlg_guildmaster', sprite: 'npc_guildmaster', name: 'Master Guild' }, 'npc_guildmaster');
  m.obj('npc', 25, 6, { npcId: 'clerk', dialogId: 'dlg_clerk', sprite: 'npc_clerk', name: 'Petugas Guild' }, 'npc_clerk');
  m.obj('npc', 55, 15, { npcId: 'guard', dialogId: 'dlg_guard', sprite: 'npc_guard', name: 'Penjaga' }, 'npc_guard');
  m.obj('sign', 38, 18, { text: 'Papan: Hutan di sebelah timur. Hati-hati.' }, 'sign_guild');
  return m;
}

// ================= FOREST =================
function buildForest(): MapBuilder {
  const m = new MapBuilder('forest', 22);
  m.border(2, 4);
  // kanopi hutan rapat di tepi atas
  for (let x = 0; x < W; x++) {
    m.tile('above', x, 0, x % 3 === 0 ? 44 : 29);
    m.tile('above', x, 1, x % 4 === 0 ? 43 : 28);
  }
  // kolam
  m.hazard(10, 6, 6, 4);
  // jalan
  m.path(2, 17, 45, 2);
  m.path(47, 8, 3, 11);
  // pintu kiri ke guild
  m.clearCollision(1, 17);
  m.clearCollision(1, 18);
  m.tile('ground', 1, 17, 7);
  m.tile('ground', 1, 18, 7);
  m.obj('door', 1, 17, { toArea: 'guild', toSpawn: 'from_forest' }, 'door_forest_guild');
  // spawn & musuh
  m.obj('spawn', 3, 17, { id: 'from_guild' }, 'spawn_from_guild');
  const slimes: [number, number][] = [[20, 14], [26, 22], [33, 13], [38, 22], [42, 16], [44, 25]];
  slimes.forEach(([x, y], i) => m.obj('enemy_spawn', x, y, { enemyId: 'enemy_slime', respawn: true }, `slime_${i + 1}`));
  // portal ke dunia iblis
  m.obj('trigger', 50, 8, { event: 'portal_forest', w: 28, h: 36 }, 'trigger_portal_forest', 28, 36);
  m.obj('portal', 50, 8, { id: 'portal_forest' }, 'portal_forest', 24, 32);
  // papan di dekat pintu
  m.obj('sign', 5, 20, { text: 'Papan: Hutan Bacaan. Slime berkeliaran di sini.' }, 'sign_forest');

  // area yang dijaga tetap bebas untuk jalan, pintu, portal, dan spawn musuh
  const reserved = new Set<string>();
  const reserve = (x0: number, y0: number, x1: number, y1: number) => {
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) reserved.add(`${xx},${yy}`);
  };
  reserve(1, 15, 9, 22); // pintu guild, spawn, papan
  reserve(46, 5, 53, 19); // jalur portal, portal, dan sekitarnya
  reserve(2, 16, 47, 19); // jalan utama
  for (const [sx, sy] of slimes) reserve(sx - 1, sy - 1, sx + 1, sy + 1);

  const freeTile = (x: number, y: number): boolean => {
    if (!m.inb(x, y) || x < 2 || x > W - 3 || y < 2 || y > H - 3) return false;
    const i = m.idx(x, y);
    if (m.collision[i] === 1) return false;
    const g = m.ground[i];
    if (g === 5 || g === 6 || g === 8 || g === 23) return false;
    if (m.decor[i] !== -1 || m.above[i] !== -1) return false;
    if (reserved.has(`${x},${y}`)) return false;
    return true;
  };
  const freeForTree = (x: number, y: number): boolean => freeTile(x, y) && freeTile(x, y - 1) && freeTile(x, y - 2);

  // pohon tetap
  const fixedTrees: [number, number, 'normal' | 'alt' | 'pine'][] = [
    [8, 25, 'normal'], [13, 12, 'alt'], [18, 27, 'normal'], [28, 7, 'pine'], [33, 27, 'normal'],
    [38, 6, 'alt'], [44, 28, 'pine'], [54, 18, 'normal'], [52, 26, 'alt'], [6, 10, 'normal'], [24, 4, 'pine'],
  ];
  for (const [x, y, kind] of fixedTrees) {
    if (freeForTree(x, y)) m.tree(x, y, kind);
  }
  // sebaran pohon acak (rimbun tapi tidak menutup jalan)
  let placedTrees = 0;
  for (let k = 0; k < 1200 && placedTrees < 40; k++) {
    const x = 2 + Math.floor(m.rnd() * (W - 4));
    const y = 3 + Math.floor(m.rnd() * (H - 6));
    if (!freeForTree(x, y)) continue;
    const roll = m.rnd();
    m.tree(x, y, roll < 0.22 ? 'pine' : roll < 0.45 ? 'alt' : 'normal');
    placedTrees++;
  }
  // batu besar & tunggul (solid)
  const scatterSolid = (tile: number, count: number) => {
    let n = 0;
    for (let k = 0; k < count * 40 && n < count; k++) {
      const x = 2 + Math.floor(m.rnd() * (W - 4));
      const y = 2 + Math.floor(m.rnd() * (H - 4));
      if (!freeTile(x, y)) continue;
      m.decor[m.idx(x, y)] = tile;
      m.collision[m.idx(x, y)] = 1;
      n++;
    }
  };
  scatterSolid(26, 14);
  scatterSolid(39, 5);
  // vegetasi & dekor kecil (tidak solid)
  const scatterSoft = (tile: number, count: number) => {
    let n = 0;
    for (let k = 0; k < count * 40 && n < count; k++) {
      const x = 2 + Math.floor(m.rnd() * (W - 4));
      const y = 2 + Math.floor(m.rnd() * (H - 4));
      if (!freeTile(x, y)) continue;
      m.decor[m.idx(x, y)] = tile;
      n++;
    }
  };
  scatterSoft(30, 70); // rumput tinggi
  scatterSoft(25, 26); // bunga
  scatterSoft(47, 12); // bunga biru
  scatterSoft(24, 28); // semak
  scatterSoft(41, 16); // pakis
  scatterSoft(40, 10); // jamur
  scatterSoft(42, 16); // kerikil
  return m;
}

// ================= DEMON 1 =================
function buildDemon1(): MapBuilder {
  const m = new MapBuilder('demon1', 33);
  m.border(2);
  // jalan utama
  m.path(4, 17, 53, 2);
  // lava
  m.hazard(20, 5, 5, 3);
  m.hazard(36, 24, 5, 3);
  m.hazard(14, 8, 3, 2);
  // dinding batu
  m.wallRect(28, 6, 3, 4, 14);
  m.wallRect(33, 26, 4, 2, 14);
  m.wallRect(8, 25, 2, 4, 10);
  m.wallRect(48, 20, 2, 2, 10);
  // pintu kanan ke demon_2
  m.clearCollision(58, 17);
  m.tile('ground', 58, 17, 7);
  m.tile('ground', 57, 17, 7);
  m.obj('door', 58, 17, { toArea: 'demon_2', toSpawn: 'from_demon1' }, 'door_demon1_demon2');
  // spawn
  m.obj('spawn', 5, 17, { id: 'from_forest' }, 'spawn_from_forest');
  m.obj('spawn', 56, 17, { id: 'from_demon2' }, 'spawn_from_demon2');
  // pintu utara ke dunia iblis 3
  m.clearCollision(30, 1);
  m.clearCollision(31, 1);
  m.tile('ground', 30, 1, 7);
  m.tile('ground', 31, 1, 7);
  m.tile('ground', 30, 2, 7);
  m.tile('ground', 31, 2, 7);
  m.path(30, 3, 2, 14);
  m.obj('door', 30, 1, { toArea: 'demon_3', toSpawn: 'from_demon1' }, 'door_demon1_demon3', 32, 16);
  m.obj('spawn', 30, 3, { id: 'from_demon3' }, 'spawn_from_demon3');
  // musuh
  const grunts: [number, number][] = [[18, 10], [26, 22], [34, 12], [44, 24], [50, 10], [12, 14]];
  grunts.forEach(([x, y], i) => m.obj('enemy_spawn', x, y, { enemyId: 'enemy_demon_grunt', respawn: true }, `grunt_${i + 1}`));
  const brutes: [number, number][] = [[30, 28], [46, 15], [42, 28]];
  brutes.forEach(([x, y], i) => m.obj('enemy_spawn', x, y, { enemyId: 'enemy_demon_brute', respawn: true }, `brute_${i + 1}`));
  // peti, catatan
  m.obj('chest', 52, 5, { id: 'chest_d1_sword', lootKind: 'equipment', lootId: 'equip_iron_sword', lootQty: 1 }, 'chest_d1_sword');
  m.obj('note', 14, 28, { noteId: 'note_demon1_02' }, 'note_demon1_02');
  // papan peringatan
  m.obj('sign', 8, 15, { text: 'Ukiran: "Celah sudah menutup. Jangan menoleh ke belakang."' }, 'sign_demon1');
  // area yang dijaga tetap bebas untuk objek penting
  const reserved = new Set<string>();
  const reserve = (x0: number, y0: number, x1: number, y1: number) => {
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) reserved.add(`${xx},${yy}`);
  };
  reserve(3, 15, 7, 19); // spawn dari_forest
  reserve(28, 1, 33, 6); // pintu utara & spawn dari_demon3
  reserve(54, 15, 58, 19); // spawn dari_demon2 + pintu ke demon_2
  reserve(50, 3, 54, 7); // peti
  reserve(12, 26, 16, 30); // catatan
  reserve(6, 13, 10, 17); // papan
  // musuh tidak boleh di atas batu
  grunts.forEach(([x, y]) => reserved.add(`${x},${y}`));
  brutes.forEach(([x, y]) => reserved.add(`${x},${y}`));
  const freeTile = (x: number, y: number): boolean => {
    if (!m.inb(x, y) || x < 2 || x > W - 3 || y < 2 || y > H - 3) return false;
    const i = m.idx(x, y);
    if (m.collision[i] === 1) return false;
    const g = m.ground[i];
    if (g === 5 || g === 6 || g === 8 || g === 23) return false;
    if (m.decor[i] !== -1 || m.above[i] !== -1) return false;
    if (reserved.has(`${x},${y}`)) return false;
    return true;
  };
  // batu besar & tunggul (solid)
  const scatterSolid = (tile: number, count: number) => {
    let n = 0;
    for (let k = 0; k < count * 40 && n < count; k++) {
      const x = 2 + Math.floor(m.rnd() * (W - 4));
      const y = 2 + Math.floor(m.rnd() * (H - 4));
      if (!freeTile(x, y)) continue;
      m.decor[m.idx(x, y)] = tile;
      m.collision[m.idx(x, y)] = 1;
      n++;
    }
  };
  scatterSolid(26, 14);
  scatterSolid(39, 5);
  return m;
}

// ================= DEMON 2 =================
function buildDemon2(): MapBuilder {
  const m = new MapBuilder('demon2', 44);
  m.border(2);
  // jalan utama & cabang
  m.path(3, 17, 30, 2);
  m.path(31, 17, 27, 2);
  m.path(55, 19, 2, 11);
  m.fill('ground', 56, 29, 2, 1, 5);
  // dinding pemisah dengan celah di tengah
  m.wallRect(28, 1, 1, 16, 2);
  m.wallRect(28, 19, 1, 14, 2);
  m.tile('ground', 28, 17, 7);
  m.tile('ground', 28, 18, 7);
  // ruang boss (kanan atas)
  m.wallRect(40, 4, 18, 1, 2);
  m.wallRect(40, 4, 1, 11, 2);
  m.wallRect(57, 4, 1, 11, 2);
  m.wallRect(40, 14, 8, 1, 2);
  m.wallRect(50, 14, 8, 1, 2);
  m.fill('ground', 41, 5, 16, 9, 11);
  // pintu gerbang terkunci ke ruang boss (48,14) & (49,14)
  m.tile('ground', 48, 14, 7);
  m.tile('ground', 49, 14, 7);
  // lava
  m.hazard(8, 6, 4, 3);
  m.hazard(48, 24, 4, 4);
  // pilar
  for (const [px, py] of [[12, 22], [22, 12], [34, 6], [36, 24], [44, 20], [52, 20]]) m.wallRect(px, py, 1, 1, 10);
  // pintu kiri ke demon_1
  m.clearCollision(1, 17);
  m.tile('ground', 1, 17, 7);
  m.tile('ground', 2, 17, 7);
  m.obj('door', 1, 17, { toArea: 'demon_1', toSpawn: 'from_demon2' }, 'door_demon2_demon1');
  // pintu kanan bawah ke gua
  m.clearCollision(58, 29);
  m.tile('ground', 58, 29, 7);
  m.tile('ground', 57, 29, 7);
  m.obj('door', 58, 29, { toArea: 'cave', toSpawn: 'from_demon2' }, 'door_demon2_cave');
  // gerbang terkunci
  m.obj('locked_gate', 48, 14, { id: 'gate_boss', requires: 'item_dungeon_key', tiles: '48,14;49,14' }, 'gate_boss', 32, 16);
  // spawn
  m.obj('spawn', 3, 17, { id: 'from_demon1' }, 'spawn_from_demon1');
  m.obj('spawn', 56, 29, { id: 'from_cave' }, 'spawn_from_cave');
  // musuh
  const grunts: [number, number][] = [[14, 11], [21, 25], [25, 9], [34, 22], [43, 26], [16, 28]];
  grunts.forEach(([x, y], i) => m.obj('enemy_spawn', x, y, { enemyId: 'enemy_demon_grunt', respawn: true }, `grunt_${i + 1}`));
  const brutes: [number, number][] = [[20, 18], [38, 10], [24, 10]];
  brutes.forEach(([x, y], i) => m.obj('enemy_spawn', x, y, { enemyId: 'enemy_demon_brute', respawn: true }, `brute_${i + 1}`));
  // boss di ruang boss
  m.obj('enemy_spawn', 48, 8, { enemyId: 'enemy_boss_warden', respawn: false }, 'boss_d2');
  // peti, catatan
  m.obj('chest', 34, 28, { id: 'chest_d2_key', lootKind: 'item', lootId: 'item_dungeon_key', lootQty: 1 }, 'chest_d2_key');
  m.obj('chest', 12, 29, { id: 'chest_d2_armor', lootKind: 'equipment', lootId: 'equip_demon_plate', lootQty: 1 }, 'chest_d2_armor');
  m.obj('note', 10, 5, { noteId: 'note_demon2_03' }, 'note_demon2_03');
  m.obj('note', 36, 7, { noteId: 'note_dungeon_04' }, 'note_dungeon_04');
  m.obj('sign', 5, 15, { text: 'Ukiran: "Gua di ujung tenggara. Iblis tidak mendekatinya."' }, 'sign_demon2');
  // area yang dijaga tetap bebas untuk objek penting
  const reserved = new Set<string>();
  const reserve = (x0: number, y0: number, x1: number, y1: number) => {
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) reserved.add(`${xx},${yy}`);
  };
  reserve(1, 15, 5, 19); // pintu kiri, spawn dari_demon1, papan
  reserve(54, 27, 58, 31); // pintu kanan bawah, spawn dari_cave, chest
  reserve(46, 12, 50, 16); // gerbang terkunci ke ruang boss
  reserve(41, 5, 56, 13); // seluruh lantai ruang boss (termasuk sekitar boss)
  reserve(32, 26, 36, 30); // chest
  reserve(10, 3, 14, 7); // note
  reserve(34, 5, 38, 9); // note
  reserve(12, 29, 12, 29); // chest_d2_armor
  // musuh tidak boleh di atas batu
  grunts.forEach(([x, y]) => reserved.add(`${x},${y}`));
  brutes.forEach(([x, y]) => reserved.add(`${x},${y}`));
  const freeTile = (x: number, y: number): boolean => {
    if (!m.inb(x, y) || x < 2 || x > W - 3 || y < 2 || y > H - 3) return false;
    const i = m.idx(x, y);
    if (m.collision[i] === 1) return false;
    const g = m.ground[i];
    if (g === 5 || g === 6 || g === 8 || g === 23) return false;
    if (m.decor[i] !== -1 || m.above[i] !== -1) return false;
    if (reserved.has(`${x},${y}`)) return false;
    return true;
  };
  // batu besar & tunggul (solid)
  const scatterSolid = (tile: number, count: number) => {
    let n = 0;
    for (let k = 0; k < count * 40 && n < count; k++) {
      const x = 2 + Math.floor(m.rnd() * (W - 4));
      const y = 2 + Math.floor(m.rnd() * (H - 4));
      if (!freeTile(x, y)) continue;
      m.decor[m.idx(x, y)] = tile;
      m.collision[m.idx(x, y)] = 1;
      n++;
    }
  };
  scatterSolid(26, 14);
  scatterSolid(39, 5);
  return m;
}

// ================= CAVE =================
function buildCave(): MapBuilder {
  const m = new MapBuilder('cave', 55);
  m.border(2);
  // genangan air tenang di sudut barat laut (jauh dari jalur utama)
  m.hazard(8, 6, 5, 3);
  // formasi batu tepi gua yang membingkai ruang tanpa mengganggu jalur
  for (const [px, py] of [
    [12, 10],
    [14, 24],
    [18, 25],
    [20, 9],
    [46, 8],
    [48, 25],
  ]) {
    m.wallRect(px, py, 1, 1, 10);
  }
  // area aman api unggun: pelataran batu bersih (tanpa karpet tile 12 yang padat)
  m.fill('ground', 24, 12, 13, 10, 11);
  // pilar sudut simetris membingkai titik fokus api unggun
  for (const [px, py] of [
    [24, 12],
    [36, 12],
    [24, 21],
    [36, 21],
  ]) {
    m.wallRect(px, py, 1, 1, 10);
  }
  // koridor utama lebar 3 tile yang menghubungkan api unggun ke pintu keluar
  m.path(37, 16, 13, 3);
  // alkof peti di timur laut dengan jalur batu pendek dari koridor utama
  m.fill('ground', 39, 9, 3, 3, 11);
  m.path(40, 12, 1, 4);
  // landasan pintu keluar
  m.fill('ground', 50, 14, 8, 7, 11);
  m.clearCollision(58, 17);
  m.clearCollision(58, 18);
  m.tile('ground', 58, 17, 7);
  m.tile('ground', 58, 18, 7);
  m.tile('ground', 57, 17, 7);
  m.tile('ground', 57, 18, 7);
  m.obj('door', 58, 17, { toArea: 'demon_2', toSpawn: 'from_cave' }, 'door_cave_demon2');
  // spawn
  m.obj('spawn', 52, 17, { id: 'from_demon2' }, 'spawn_from_demon2');
  // api unggun (titik fokus utama), catatan, peti, dan papan selamat datang
  m.obj('campfire_spot', 30, 16, { id: 'cave_campfire' }, 'campfire_cave');
  m.obj('note', 26, 14, { noteId: 'note_cave_01' }, 'note_cave_01');
  m.obj('chest', 40, 10, { id: 'chest_cave_armor', lootKind: 'equipment', lootId: 'equip_leather_armor', lootQty: 1 }, 'chest_cave_armor');
  m.obj('sign', 49, 15, { text: 'Papan tua: "Gua ini aman. Istirahatlah."' }, 'sign_cave');
  m.scatterDecor(46, 9);
  return m;
}

// ================= DEMON 3 =================
function buildDemon3(): MapBuilder {
  const m = new MapBuilder('demon2', 77);
  m.border(2);
  // Tema berbeda: arena pulau obsidian & kolam lava besar di sekeliling jalur silang
  m.hazard(5, 5, 18, 9);
  m.hazard(37, 5, 18, 9);
  m.hazard(5, 20, 18, 9);
  m.hazard(37, 20, 18, 9);

  // Jembatan silang utama lebar 4 tile
  m.fill('ground', 26, 4, 8, 28, 11);
  m.fill('ground', 6, 15, 48, 4, 11);
  // Pulau tengah tempat pertarungan
  m.fill('ground', 23, 11, 14, 12, 11);

  // Pintu utara menuju dunia iblis 4
  m.clearCollision(30, 1);
  m.clearCollision(31, 1);
  m.tile('ground', 30, 1, 7);
  m.tile('ground', 31, 1, 7);
  m.tile('ground', 30, 2, 7);
  m.tile('ground', 31, 2, 7);
  m.tile('ground', 30, 3, 11);
  m.tile('ground', 31, 3, 11);
  m.obj('door', 30, 1, { toArea: 'demon_4', toSpawn: 'from_demon3' }, 'door_demon3_demon4', 32, 16);
  m.obj('spawn', 30, 4, { id: 'from_demon4' }, 'spawn_from_demon4');

  // Pintu barat menuju dunia iblis 5
  m.clearCollision(1, 16);
  m.clearCollision(1, 17);
  m.tile('ground', 1, 16, 7);
  m.tile('ground', 1, 17, 7);
  m.tile('ground', 2, 16, 7);
  m.tile('ground', 2, 17, 7);
  m.path(2, 16, 5, 2);
  m.obj('door', 1, 16, { toArea: 'demon_5', toSpawn: 'from_demon3' }, 'door_demon3_demon5', 16, 32);
  m.obj('spawn', 4, 16, { id: 'from_demon5' }, 'spawn_from_demon5');

  // Pintu timur menuju dunia iblis 6 (Sarang Wyvern)
  m.clearCollision(58, 16);
  m.clearCollision(58, 17);
  m.tile('ground', 58, 16, 7);
  m.tile('ground', 58, 17, 7);
  m.tile('ground', 57, 16, 7);
  m.tile('ground', 57, 17, 7);
  m.path(53, 16, 5, 2);
  m.obj('door', 58, 16, { toArea: 'demon_6', toSpawn: 'from_demon3' }, 'door_demon3_demon6', 16, 32);
  m.obj('spawn', 55, 16, { id: 'from_demon6' }, 'spawn_from_demon6');

  // Pintu selatan kembali ke demon_1
  m.clearCollision(30, 32);
  m.clearCollision(31, 32);
  m.tile('ground', 30, 32, 7);
  m.tile('ground', 31, 32, 7);
  m.tile('ground', 30, 31, 7);
  m.tile('ground', 31, 31, 7);
  m.obj('door', 30, 32, { toArea: 'demon_1', toSpawn: 'from_demon3' }, 'door_demon3_demon1', 32, 16);
  m.obj('spawn', 30, 29, { id: 'from_demon1' }, 'spawn_from_demon1');

  // Pilar penanda di sudut pulau tengah
  for (const [px, py] of [
    [23, 11],
    [36, 11],
    [23, 22],
    [36, 22],
  ]) {
    m.wallRect(px, py, 1, 1, 10);
  }

  // Musuh: Iblis Terbang (sakit, charge lama) & Iblis Kecil (cepat, damage kecil)
  const flyers: [number, number][] = [
    [16, 16],
    [44, 16],
    [29, 7],
    [30, 16],
  ];
  flyers.forEach(([x, y], i) =>
    m.obj('enemy_spawn', x, y, { enemyId: 'enemy_demon_flyer', respawn: true }, `flyer_${i + 1}`),
  );

  const imps: [number, number][] = [
    [26, 24],
    [33, 24],
    [12, 17],
    [47, 17],
    [28, 12],
    [32, 12],
  ];
  imps.forEach(([x, y], i) =>
    m.obj('enemy_spawn', x, y, { enemyId: 'enemy_demon_imp', respawn: true }, `imp_${i + 1}`),
  );

  m.obj('sign', 28, 28, { text: 'Peringatan: "Awas bayangan di langit dan langkah cepat."' }, 'sign_demon3');
  m.scatterDecor(46, 9);
  return m;
}

// ================= DEMON 4 =================
function buildDemon4(): MapBuilder {
  const m = new MapBuilder('demon2', 91);
  m.border(2);
  // Pelataran benteng batu luas khusus pertarungan melawan Golem Obsidian
  m.fill('ground', 10, 6, 40, 22, 11);
  m.hazard(4, 6, 5, 22);
  m.hazard(51, 6, 5, 22);

  // Pilar batu besar di sisi kiri & kanan arena
  for (const [px, py] of [
    [16, 10],
    [43, 10],
    [16, 22],
    [43, 22],
  ]) {
    m.wallRect(px, py, 2, 2, 10);
  }

  // Pintu selatan kembali ke demon_3
  m.clearCollision(30, 32);
  m.clearCollision(31, 32);
  m.tile('ground', 30, 32, 7);
  m.tile('ground', 31, 32, 7);
  m.tile('ground', 30, 31, 7);
  m.tile('ground', 31, 31, 7);
  m.path(29, 28, 4, 4);
  m.obj('door', 30, 32, { toArea: 'demon_3', toSpawn: 'from_demon4' }, 'door_demon4_demon3', 32, 16);
  m.obj('spawn', 30, 29, { id: 'from_demon3' }, 'spawn_from_demon3');

  // Musuh: 3 Golem Obsidian (HP 650, gerak lambat, serangan standar)
  const golems: [number, number][] = [
    [22, 14],
    [38, 14],
    [30, 12],
  ];
  golems.forEach(([x, y], i) =>
    m.obj('enemy_spawn', x, y, { enemyId: 'enemy_demon_golem', respawn: true }, `golem_${i + 1}`),
  );

  m.obj('sign', 28, 28, { text: 'Ukiran: "Raksasa batu tidak cepat, tetapi sulit tumbang."' }, 'sign_demon4');
  m.scatterDecor(46, 9);
  return m;
}

// ================= DEMON 5 =================
function buildDemon5(): MapBuilder {
  const m = new MapBuilder('demon2', 113);
  m.border(2);

  // Konsep berbeda: Labirin Katedral Terpecah dengan 3 lorong & altar barat
  // Koridor atas dan bawah yang menghubungkan seluruh sisi
  m.fill('ground', 6, 4, 48, 4, 11);
  m.fill('ground', 6, 25, 48, 4, 11);
  // 3 lorong vertikal paralel
  m.fill('ground', 8, 8, 5, 17, 11); // altar barat
  m.fill('ground', 26, 8, 6, 17, 11); // lorong tengah
  m.fill('ground', 46, 8, 6, 17, 11); // lorong timur (pintu masuk)

  // Kanal lava memanjang di antara lorong-lorong katedral
  m.hazard(15, 9, 9, 15);
  m.hazard(34, 9, 10, 15);

  // Jembatan sempit penghubung tengah
  m.fill('ground', 13, 15, 13, 3, 11);
  m.fill('ground', 32, 15, 14, 3, 11);

  // Pilar katedral simetris di koridor atas & bawah
  for (const [px, py] of [
    [18, 5],
    [38, 5],
    [18, 26],
    [38, 26],
  ]) {
    m.wallRect(px, py, 2, 2, 10);
  }

  // Pintu timur kembali ke demon_3
  m.clearCollision(58, 16);
  m.clearCollision(58, 17);
  m.tile('ground', 58, 16, 7);
  m.tile('ground', 58, 17, 7);
  m.tile('ground', 57, 16, 7);
  m.tile('ground', 57, 17, 7);
  m.path(52, 16, 6, 2);
  m.obj('door', 58, 16, { toArea: 'demon_3', toSpawn: 'from_demon5' }, 'door_demon5_demon3', 16, 32);
  m.obj('spawn', 54, 16, { id: 'from_demon3' }, 'spawn_from_demon3');

  // Campuran musuh: Iblis Terbang, Iblis Kecil, dan 1 Golem penjaga altar
  m.obj('enemy_spawn', 10, 14, { enemyId: 'enemy_demon_golem', respawn: true }, 'd5_golem_1');
  m.obj('enemy_spawn', 29, 10, { enemyId: 'enemy_demon_flyer', respawn: true }, 'd5_flyer_1');
  m.obj('enemy_spawn', 29, 22, { enemyId: 'enemy_demon_flyer', respawn: true }, 'd5_flyer_2');
  m.obj('enemy_spawn', 48, 12, { enemyId: 'enemy_demon_imp', respawn: true }, 'd5_imp_1');
  m.obj('enemy_spawn', 48, 21, { enemyId: 'enemy_demon_imp', respawn: true }, 'd5_imp_2');
  m.obj('enemy_spawn', 20, 16, { enemyId: 'enemy_demon_imp', respawn: true }, 'd5_imp_3');

  // Peti hadiah di sudut altar barat laut
  m.obj(
    'chest',
    10,
    6,
    { id: 'chest_d5_meat', lootKind: 'item', lootId: 'item_strange_meat_cooked', lootQty: 3 },
    'chest_d5_meat',
  );
  m.obj('sign', 52, 14, { text: 'Ukiran: "Lorong barat dijaga raksasa batu."' }, 'sign_demon5');
  m.scatterDecor(46, 9);
  return m;
}

// ================= DEMON 6 (BOSS WILAYAH: WYVERN) =================
function buildDemon6(): MapBuilder {
  const m = new MapBuilder('demon2', 137);
  m.border(2);

  // Arena puncak melingkar dikelilingi lautan lava
  m.hazard(2, 2, 56, 30);
  m.fill('ground', 12, 6, 36, 22, 11);
  // Jembatan masuk barat dari demon_3
  m.fill('ground', 2, 15, 10, 4, 11);
  // Bersihkan collision pada seluruh arena & jembatan masuk (hazard mengisi collision = 1)
  for (let y = 6; y < 28; y++) for (let x = 12; x < 48; x++) m.clearCollision(x, y);
  for (let y = 15; y < 19; y++) for (let x = 2; x < 12; x++) m.clearCollision(x, y);

  // Pilar penahan angin di empat sudut arena
  for (const [px, py] of [
    [14, 8],
    [44, 8],
    [14, 24],
    [44, 24],
  ]) {
    m.wallRect(px, py, 2, 2, 10);
  }

  // Pintu barat kembali ke demon_3
  m.clearCollision(1, 16);
  m.clearCollision(1, 17);
  m.tile('ground', 1, 16, 7);
  m.tile('ground', 1, 17, 7);
  m.tile('ground', 2, 16, 7);
  m.tile('ground', 2, 17, 7);
  m.obj('door', 1, 16, { toArea: 'demon_3', toSpawn: 'from_demon6' }, 'door_demon6_demon3', 16, 32);
  m.obj('spawn', 5, 16, { id: 'from_demon3' }, 'spawn_from_demon3');

  // Boss wilayah: Wyvern Kuno (8 pola serangan: 4 darat, 4 udara)
  m.obj('enemy_spawn', 34, 16, { enemyId: 'enemy_boss_wyvern', respawn: false }, 'boss_wyvern_1');
  m.obj('sign', 8, 14, { text: 'Peringatan: "Puncak Wyvern Kuno. Tidak ada ampun bagi yang ceroboh."' }, 'sign_demon6');
  return m;
}

const maps: Record<string, MapBuilder> = {
  guild: buildGuild(),
  forest: buildForest(),
  demon_1: buildDemon1(),
  demon_2: buildDemon2(),
  demon_3: buildDemon3(),
  demon_4: buildDemon4(),
  demon_5: buildDemon5(),
  demon_6: buildDemon6(),
  cave: buildCave(),
};

for (const [name, m] of Object.entries(maps)) {
  const tmj = m.toTmj() as { layers: { name: string; data?: number[] }[] };
  // Pastikan titik spawn tidak tertimpa collision
  for (const o of m.objects) {
    if (o.type === 'spawn') {
      const tx = Math.floor(o.x / TILE);
      const ty = Math.floor(o.y / TILE);
      const col = tmj.layers.find((l) => l.name === 'collision')!.data!;
      if (col[ty * W + tx] === 1) {
        console.warn(`[${name}] spawn ${o.name} di tile solid (${tx},${ty}) - dibuka`);
        col[ty * W + tx] = 0;
      }
    }
  }
  writeText(`public/assets/maps/${name}.tmj`, JSON.stringify(tmj, null, 1));
  console.log(`map ${name}: ${m.objects.length} objek`);
}
