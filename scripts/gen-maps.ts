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
        let t = 24; // tembok toko
        if (yy === 0) t = 25; // atap toko
        else if (yy === 1) t = (xx + y) % 2 === 0 ? 26 : 10; // genteng + jendela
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
        // bangunan adat pakai batu/dahan, lebih sederhana
        let t = 10; // tembok batu
        if (yy === 0) t = 25; // atap
        else if (yy === 1 && (xx === 0 || xx === w - 1)) t = 11; // pilar sisi
        else if (yy === h - 1 && tx === doorX) t = 18; // pintu
        else if (yy === h - 2 && (xx === 0 || xx === w - 1)) t = 11; // pilar atas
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
          this.ground[i] = 32; // pagar / batu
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
    // tiang pagar tambahan di 4 sudut (dekor)
    for (const [sx, sy] of [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1]]) {
      if (this.inb(sx, sy)) {
        const i = this.idx(sx, sy);
        this.decor[i] = 33; // tiang pagar
      }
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
  m.border(2);
  // Aula guild di bagian atas: atap di layer above, fasad tembok dengan jendela & pintu
  m.wallRect(4, 1, 52, 3, 2);
  m.wallRect(4, 4, 1, 1, 2);
  m.wallRect(55, 4, 1, 1, 2);
  for (let x = 3; x <= 56; x++) {
    m.tile('above', x, 1, 21);
    m.tile('above', x, 2, x % 2 === 0 ? 19 : 20);
  }
  for (let x = 4; x <= 55; x++) m.tile('ground', x, 3, 16);
  for (const wx of [8, 14, 20, 26, 32, 38, 44, 50]) m.tile('ground', wx, 3, 17);
  m.tile('ground', 30, 3, 18);
  // pilar dalam ruangan
  for (const px of [10, 20, 40, 50]) {
    m.wallRect(px, 7, 1, 1, 10);
  }
  // karpet menuju NPC
  m.fill('ground', 28, 5, 5, 2, 12);
  m.fill('ground', 29, 7, 3, 3, 12);

  // lapangan batu di depan aula
  m.cobble(24, 12, 15, 5);
  // sumur di lapangan (2x2 tile)
  m.wallRect(34, 13, 1, 1, 32);
  m.wallRect(35, 13, 1, 1, 33);
  m.wallRect(34, 14, 1, 1, 34);
  m.wallRect(35, 14, 1, 1, 35);

  // rumah-rumah warga
  m.house(7, 10, 7); // kiri atas, pintu (10,15)
  m.house(45, 9, 7); // kanan atas, pintu (48,14)
  m.house(7, 22, 7); // kiri bawah, pintu (10,27)
  m.house(17, 22, 6); // tengah kiri bawah, pintu (19,27)
  m.house(45, 21, 7); // kanan bawah, pintu (48,26)

  // rumah tambahan di area terbuka (variasi ukuran & posisi)
  m.house(2, 17, 5); // bangunan kecil kiri, pintu (4,22)
  m.house(11, 27, 6); // rumah di trotoar bawah, pintu (13,32)
  m.house(24, 28, 6); // rumah di area terbuka tengah-bawah, pintu (26,33)
  m.house(30, 30, 4); // rumah kecil di ujung bawah, pintu (31,34)

  // toko / warung kecil di area kanan-tengah
  m.toko(40, 10, 4); // warung di sebelah timur, pintu (41,14)
  m.clearCollision(41, 14); // buka pintu warung agar pemain bisa masuk
  m.obj('door', 41, 15, { toArea: 'guild_inside' }, 'door_toko');

  // bangunan adat / balai desa di area kiri-tengah
  m.bangunanAdat(6, 20, 5); // bangunan adat di kiri, pintu (8,24)
  m.obj('door', 8, 25, { toArea: 'guild_balai' }, 'door_bangunan_adat');

  // kandang biri-biri di area terbuka kanan-bawah
  m.kandang(43, 24, 4, 3); // kandang di samping trotoar bawah

  // gudang kecil / pos penjaga di area terbuka kanan-bawah
  m.wallRect(49, 20, 6, 4, 2); // dinding luar gudang
  m.wallRect(49, 21, 1, 2, 10); // pilar kiri gudang
  m.wallRect(54, 21, 1, 2, 10); // pilar kanan gudang
  m.tile('ground', 50, 20, 17); m.tile('ground', 51, 20, 18); m.tile('ground', 52, 20, 17); // atap
  m.tile('ground', 50, 23, 16); m.tile('ground', 51, 23, 16); // tembok dalam
  m.tile('ground', 50, 24, 18); m.tile('ground', 51, 24, 17); // tembok dalam + jendela
  m.tile('ground', 52, 23, 17); // tembok kanan
  // pintu gudang di ATAS (menghadap ke daerah utama, y=19)
  m.tile('ground', 50, 19, 18); // pintu gudang kiri
  m.tile('ground', 51, 19, 18); // pintu gudang kanan
  m.clearCollision(50, 19);
  m.clearCollision(51, 19);

  // trotoar batu penghubung
  m.cobble(10, 16, 15, 1); // pintu rumah A -> lapangan
  m.cobble(38, 16, 11, 1); // lapangan -> depan rumah B
  m.cobble(48, 15, 1, 2); // pintu rumah B -> trotoar
  m.cobble(48, 27, 1, 2); // pintu rumah D -> trotoar bawah
  m.cobble(10, 28, 39, 1); // trotoar bawah (rumah C, E, D, jalan utama)
  m.cobble(4, 23, 2, 1); // trotoar ke rumah kecil kiri (2,17)
  m.cobble(13, 28, 3, 1); // trotoar ke rumah (11,27)
  m.cobble(55, 12, 1, 2); // trotoar ke toko (55,11)
  m.cobble(41, 16, 1, 2); // trotoar ke warung (40,10) - vertikal di bawah pintu
  m.cobble(8, 25, 3, 1); // trotoar ke bangunan adat (6,20) - depan pintu
  m.cobble(44, 27, 4, 1); // trotoar ke kandang (43,24) - diperpanjang ke trotoar utama

  // jalan tanah ke pintu kanan + jalan vertikal
  m.path(31, 17, 27, 2);
  m.path(31, 19, 2, 12);
  // pintu keluar kanan
  m.clearCollision(58, 17);
  m.clearCollision(58, 18);
  m.tile('ground', 58, 17, 7);
  m.tile('ground', 58, 18, 7);
  m.tile('ground', 57, 17, 7);
  m.tile('ground', 57, 18, 7);
  m.obj('door', 58, 17, { toArea: 'forest', toSpawn: 'from_guild' }, 'door_guild_forest');

  // objek
  m.obj('spawn', 31, 26, { id: 'start' }, 'spawn_start');
  m.obj('spawn', 55, 17, { id: 'from_forest' }, 'spawn_from_forest');
  m.obj('npc', 30, 7, { npcId: 'guildmaster', dialogId: 'dlg_guildmaster', sprite: 'npc_guildmaster', name: 'Master Guild' }, 'npc_guildmaster');
  m.obj('npc', 23, 8, { npcId: 'clerk', dialogId: 'dlg_clerk', sprite: 'npc_clerk', name: 'Petugas Guild' }, 'npc_clerk');
  m.obj('npc', 52, 16, { npcId: 'guard', dialogId: 'dlg_guard', sprite: 'npc_guard', name: 'Penjaga' }, 'npc_guard');
  m.obj('sign', 36, 20, { text: 'Papan: Hutan di sebelah timur. Hati-hati.' }, 'sign_guild');

  // properti kota: lampu, tong, peti, kardus
  m.prop(26, 12, 36, true);
  m.prop(36, 12, 36, true);
  m.prop(5, 16, 36, true);
  m.prop(53, 19, 36, true);
  m.prop(14, 15, 37, true);
  m.prop(6, 14, 37, true);
  m.prop(44, 14, 38, true);
  m.prop(54, 14, 38, true); // peti di samping npc_guard (54,14)
  m.prop(6, 23, 37, true);
  m.prop(14, 26, 38, true);
  m.prop(16, 23, 37, true);
  m.prop(23, 26, 38, true);
  m.prop(52, 25, 37, true);
  m.prop(44, 24, 38, true);
  // properti tambahan di area terbuka
  m.prop(8, 19, 36, true);  // lampu di area kiri
  m.prop(18, 20, 36, true); // lampu di area tengah-kiri
  m.prop(28, 30, 36, true); // lampu di area terbuka tengah-bawah
  m.prop(40, 30, 36, true); // lampu di area kanan-bawah
  m.prop(3, 20, 37, true);  // tong di area kiri
  m.prop(20, 23, 37, true); // tong di area tengah-kiri
  m.prop(47, 23, 38, true); // peti di area terbuka kanan-bawah
  m.prop(50, 19, 38, true); // peti di samping pintu gudang
  m.prop(25, 31, 37, true); // tong di area terbuka tengah-bawah
  m.prop(33, 31, 38, true); // peti di area terbuka tengah-bawah
  m.prop(19, 29, 37, true); // tong di area terbuka kiri-bawah
  // peti di dalam gudang (di tile yang tidak ditutupi dinding)
  m.prop(51, 22, 38, true);
  // properti tambahan untuk area baru
  m.prop(41, 11, 36, true); // lampu di depan warung
  m.prop(5, 21, 37, true);  // tong di sebelah bangunan adat
  m.prop(42, 25, 38, true); // peti di samping kandang

  // dekor taman (hindari lintasan & objek)
  const objTiles = new Set<string>();
  for (const o of m.objects) {
    const tx = Math.floor(o.x / TILE);
    const ty = Math.floor((o.y - 1) / TILE);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) objTiles.add(`${tx + dx},${ty + dy}`);
  }
  const avoid = (x: number, y: number): boolean => {
    if (x > 26 && x < 36 && y > 3 && y < 20) return true;
    return objTiles.has(`${x},${y}`);
  };
  m.scatterDecor(22, 25, avoid);
  m.scatterDecor(12, 24, avoid);
  m.scatterDecor(10, 42, avoid);
  m.scatterDecor(8, 47, avoid);
  // pastikan pintu gudang tetap bisa diakses (terutama jika scatterDecor menaruh decor solid di atasnya)
  m.clearCollision(50, 19);
  m.clearCollision(51, 19);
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
  // musuh
  const grunts: [number, number][] = [[18, 10], [26, 22], [34, 12], [44, 24], [50, 10]];
  grunts.forEach(([x, y], i) => m.obj('enemy_spawn', x, y, { enemyId: 'enemy_demon_grunt', respawn: true }, `grunt_${i + 1}`));
  const brutes: [number, number][] = [[30, 28], [46, 15]];
  brutes.forEach(([x, y], i) => m.obj('enemy_spawn', x, y, { enemyId: 'enemy_demon_brute', respawn: true }, `brute_${i + 1}`));
  // peti, catatan
  m.obj('chest', 52, 5, { id: 'chest_d1_sword', lootKind: 'equipment', lootId: 'equip_iron_sword', lootQty: 1 }, 'chest_d1_sword');
  m.obj('note', 14, 28, { noteId: 'note_demon1_02' }, 'note_demon1_02');
  // papan peringatan
  m.obj('sign', 8, 15, { text: 'Ukiran: "Celah sudah menutup. Jangan menoleh ke belakang."' }, 'sign_demon1');
  m.scatterDecor(60, 9);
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
  m.wallRect(41, 5, 16, 9, 11);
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
  const grunts: [number, number][] = [[14, 11], [21, 25], [25, 9], [34, 22], [43, 26]];
  grunts.forEach(([x, y], i) => m.obj('enemy_spawn', x, y, { enemyId: 'enemy_demon_grunt', respawn: true }, `grunt_${i + 1}`));
  const brutes: [number, number][] = [[20, 18], [38, 10]];
  brutes.forEach(([x, y], i) => m.obj('enemy_spawn', x, y, { enemyId: 'enemy_demon_brute', respawn: true }, `brute_${i + 1}`));
  // boss di ruang boss
  m.obj('enemy_spawn', 48, 8, { enemyId: 'enemy_boss_warden', respawn: false }, 'boss_d2');
  // peti, catatan
  m.obj('chest', 34, 28, { id: 'chest_d2_key', lootKind: 'item', lootId: 'item_dungeon_key', lootQty: 1 }, 'chest_d2_key');
  m.obj('chest', 12, 29, { id: 'chest_d2_armor', lootKind: 'equipment', lootId: 'equip_demon_plate', lootQty: 1 }, 'chest_d2_armor');
  m.obj('note', 10, 5, { noteId: 'note_demon2_03' }, 'note_demon2_03');
  m.obj('note', 36, 7, { noteId: 'note_dungeon_04' }, 'note_dungeon_04');
  m.obj('sign', 5, 15, { text: 'Ukiran: "Gua di ujung tenggara. Iblis tidak mendekatinya."' }, 'sign_demon2');
  m.scatterDecor(60, 9);
  return m;
}

// ================= CAVE =================
function buildCave(): MapBuilder {
  const m = new MapBuilder('cave', 55);
  m.border(2);
  // genangan air & formasi batu
  m.hazard(8, 6, 5, 3);
  for (const [px, py] of [[18, 22], [20, 22], [42, 22], [44, 22], [12, 14], [48, 10], [16, 8], [46, 26]]) {
    m.wallRect(px, py, 1, 1, 10);
  }
  // area api unggun: karpet batu
  m.fill('ground', 26, 13, 9, 7, 11);
  m.fill('ground', 28, 14, 5, 5, 12);
  // jalan keluar
  m.path(31, 17, 24, 2);
  m.fill('ground', 50, 13, 8, 9, 11);
  m.clearCollision(58, 17);
  m.clearCollision(58, 18);
  m.tile('ground', 58, 17, 7);
  m.tile('ground', 58, 18, 7);
  m.tile('ground', 57, 17, 7);
  m.tile('ground', 57, 18, 7);
  m.obj('door', 58, 17, { toArea: 'demon_2', toSpawn: 'from_cave' }, 'door_cave_demon2');
  // spawn
  m.obj('spawn', 52, 17, { id: 'from_demon2' }, 'spawn_from_demon2');
  // api unggun, catatan, peti
  m.obj('campfire_spot', 30, 16, { id: 'cave_campfire' }, 'campfire_cave');
  m.obj('note', 23, 11, { noteId: 'note_cave_01' }, 'note_cave_01');
  m.obj('chest', 40, 9, { id: 'chest_cave_armor', lootKind: 'equipment', lootId: 'equip_leather_armor', lootQty: 1 }, 'chest_cave_armor');
  m.obj('sign', 46, 20, { text: 'Papan tua: "Gua ini aman. Istirahatlah."' }, 'sign_cave');
  m.scatterDecor(46, 9);
  return m;
}

const maps: Record<string, MapBuilder> = {
  guild: buildGuild(),
  forest: buildForest(),
  demon_1: buildDemon1(),
  demon_2: buildDemon2(),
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
