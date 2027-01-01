# ARCHITECT.md: A Traveler Pledge

> Dokumen arsitektur teknis untuk MVP **A Traveler Pledge** (game web RPG adventure piksel 2D top-down).
> Versi 1.0 · 8 Desember 2026 · Mengacu pada PRD draf 8.

## Daftar Isi

1. [Tujuan dan Lingkup](#1-tujuan-dan-lingkup)
2. [Gambaran Arsitektur](#2-gambaran-arsitektur)
3. [Stack dan Keputusan Teknis](#3-stack-dan-keputusan-teknis)
4. [Package Manager: Bun](#4-package-manager-bun)
5. [Dependensi](#5-dependensi)
6. [Struktur Repositori](#6-struktur-repositori)
7. [Inti Engine: Loop, Scene, Service, Event](#7-inti-engine-loop-scene-service-event)
8. [Entity dan Sistem](#8-entity-dan-sistem)
9. [Dunia, Peta, dan Rendering](#9-dunia-peta-dan-rendering)
10. [Input](#10-input)
11. [Sistem Combat](#11-sistem-combat)
12. [Makanan, Inventori, dan Catatan](#12-makanan-inventori-dan-catatan)
13. [Struktur Data (Pengganti Database)](#13-struktur-data-pengganti-database)
14. [Save dan Load](#14-save-dan-load)
15. [Alur dan Flowchart](#15-alur-dan-flowchart)
16. [Pengujian](#16-pengujian)
17. [Build dan Rilis ke itch.io](#17-build-dan-rilis-ke-itchio)
18. [Pemetaan ke Roadmap PRD](#18-pemetaan-ke-roadmap-prd)
19. [Asumsi yang Perlu Dikonfirmasi](#19-asumsi-yang-perlu-dikonfirmasi)
20. [Di Luar Lingkup Dokumen Ini](#20-di-luar-lingkup-dokumen-ini)

---

## 1. Tujuan dan Lingkup

Dokumen ini menjelaskan **bagaimana** MVP dibangun: struktur kode, pola arsitektur, stack, dependensi, alur data, dan alur logika utama. **Apa** yang dibangun (fitur, cerita, aturan permainan) ada di PRD.

Lingkup MVP yang relevan untuk arsitektur:

- Single-player, dimuat dari web (butuh koneksi internet untuk memuat game), **tanpa backend dan tanpa database**.
- Progres disimpan di browser pemain sebagai JSON.
- 5 peta: guild, hutan, 2 area dunia iblis (salah satunya dungeon kecil), dan gua sebagai tempat aman.
- Combat real-time dengan satu tombol serang (sekaligus parry) dan satu tombol dash/dodge.
- Inventori kecil (3 slot, 12 per tumpukan), equipment dengan slot khusus, makanan dari daging yang dibakar.
- Target: browser desktop dan perangkat sentuh mobile dengan kontrol sentuh virtual. Rilis sebagai demo gratis di itch.io.

## 2. Gambaran Arsitektur

### 2.1 Prinsip

1. **Logika dipisah dari tampilan.** Sistem game (combat, quest, inventori) tidak mengimpor PixiJS. Objek PixiJS hanya disentuh oleh lapisan render dan UI.
2. **Berbasis data.** Item, musuh, serangan, quest, dialog, catatan, dan metadata area didefinisikan di JSON, divalidasi saat boot.
3. **Fixed timestep untuk logika.** Logika berjalan di 60 update/detik tetap, render mengikuti refresh rate. Jendela waktu dodge dan parry bergantung pada ini, sehingga harus deterministik.
4. **Komposisi, bukan pewarisan dalam.** Entity ringan berisi komponen. Hierarki pewarisan dibatasi paling dalam satu tingkat.
5. **Komunikasi longgar lewat event bus** antar sistem (musuh mati, item diambil, area dimasuki).
6. **Satu pintu akses state permanen** lewat `SaveRepository`, sehingga penyimpanan lokal bisa diganti tanpa mengubah game (misalnya cloud save di rilis berikutnya).

### 2.2 Diagram Komponen

```mermaid
flowchart TB
  Main["main.ts"] --> Game
  Main --> Touch["TouchInputAdapter (overlay sentuh)"]
  Touch --> Input
  Game --> Loop["GameLoop (fixed timestep)"]
  Game --> Services
  Game --> SM["SceneManager (stack)"]

  subgraph Services
    Assets["AssetLoader"]
    Audio["AudioManager"]
    Input["InputManager"]
    Content["ContentRepository (JSON)"]
    Save["SaveRepository"]
    Bus["EventBus"]
    Clock["GameClock"]
  end

  SM --> Boot["BootScene"]
  SM --> Menu["MenuScene"]
  SM --> World["WorldScene"]
  SM --> Pause["PauseScene (overlay)"]
  SM --> Dialog["DialogScene (overlay)"]

  World --> Areas["AreaManager"]
  World --> Entities["Entities + Components"]
  World --> Systems["Systems (urutan tetap)"]
  World --> View["Render sync + Camera + UI"]
```

### 2.3 Lapisan

| Lapisan | Isi | Boleh impor PixiJS? |
|---|---|---|
| Domain | `combat/`, `game/`, `content/`, `save/`, `ai/`, `utils/` | Tidak |
| Simulasi | `ecs/`, `systems/`, `entities/` (data dan logika) | Tidak, kecuali komponen `SpriteView` |
| Presentasi | `scenes/`, `world/` (render), `ui/`, `assets/`, `audio/` | Ya |

Aturan praktis: unit test hanya mengimpor Domain dan Simulasi, sehingga bisa berjalan tanpa browser.

## 3. Stack dan Keputusan Teknis

| Lapisan | Pilihan | Catatan |
|---|---|---|
| Renderer | **PixiJS v8** | Pilihan pemilik proyek. Inisialisasi asinkron (`await app.init(...)`). |
| Bahasa | **TypeScript** (strict) | Pilihan pemilik proyek. |
| Package manager | **Bun** | Lihat bagian 4. |
| Build tool | **Vite** | Dev server cepat, build statis. |
| Peta | **Tiled** (`.tmj`) + loader sendiri | Render tile memakai `@pixi/tilemap` (verifikasi kompatibilitas versi dengan PixiJS v8). Cadangan: render per chunk sebagai sprite atau texture hasil bake. |
| Audio | **Howler.js** | Audio baru bisa diputar setelah interaksi pertama pengguna. |
| Validasi data | **Zod** | Validasi JSON konten saat boot dan validasi data save yang diimpor. |
| Penyimpanan lokal | **IndexedDB** via `idb-keyval`, cadangan `localStorage` | Hanya JSON. |
| Pathfinding | A* sendiri di grid (`ai/astar.ts`) | Cukup kecil, tanpa dependensi tambahan. |
| Collision | AABB sendiri berbasis grid tile | Tanpa library fisika. |
| Test | **Vitest** | Untuk logika murni. |
| Lint dan format | ESLint (typescript-eslint) + Prettier | |
| Editor aset | Tiled (peta), Aseprite atau sejenisnya (sprite) | Dipakai di luar repo. |
| Hosting | **itch.io** (HTML5, unggah ZIP) | Demo gratis. |

### 3.1 Keputusan Rendering Piksel

- **Resolusi internal 480x270** (16:9) dengan tile 16x16 (asumsi, lihat bagian 19).
- Canvas di-scale ke ukuran layar dengan **faktor bilangan bulat** lewat CSS (`image-rendering: pixelated`), sisanya diberi letterbox.
- Skala tekstur default `nearest`, tanpa antialias, `roundPixels` aktif.

```ts
// src/main.ts (inti)
import { Application, TextureSource } from 'pixi.js';

TextureSource.defaultOptions.scaleMode = 'nearest';

const app = new Application();
await app.init({
  width: 480,
  height: 270,
  antialias: false,
  roundPixels: true,
  background: '#0b0b12',
  preference: 'webgl',
});
document.getElementById('game')!.appendChild(app.canvas);
```

## 4. Package Manager: Bun

Bun dipakai sebagai **package manager dan task runner**. Vite tetap menjadi bundler. Vite berjalan di Node secara default, jadi **Node.js LTS tetap perlu terpasang** di mesin pengembangan.

### 4.1 Instalasi Bun

```bash
# macOS / Linux
curl -fsSL https://bun.sh/install | bash

# Windows (PowerShell)
powershell -c "irm bun.sh/install.ps1 | iex"

bun --version
```

### 4.2 Inisialisasi Proyek

```bash
bun create vite a-traveler-pledge --template vanilla-ts
cd a-traveler-pledge
bun install
```

### 4.3 Perintah Sehari-hari

| Tujuan | Perintah |
|---|---|
| Install semua dependensi | `bun install` |
| Tambah dependensi runtime | `bun add <paket>` |
| Tambah dependensi dev | `bun add -d <paket>` |
| Hapus dependensi | `bun remove <paket>` |
| Jalankan dev server | `bun run dev` |
| Build produksi | `bun run build` |
| Jalankan test | `bun run test` |
| Cek tipe | `bun run typecheck` |

> **Penting:** gunakan `bun run test`, **bukan** `bun test`. Perintah `bun test` memanggil test runner bawaan Bun, bukan Vitest.

### 4.4 Skrip `package.json`

```json
{
  "name": "a-traveler-pledge",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "eslint .",
    "format": "prettier --write ."
  }
}
```

Lockfile (`bun.lock`, atau `bun.lockb` pada Bun versi lama) wajib di-commit. Catat versi Bun yang dipakai di `README.md`.

## 5. Dependensi

### 5.1 Runtime

```bash
bun add pixi.js @pixi/tilemap howler idb-keyval zod
```

| Paket | Fungsi |
|---|---|
| `pixi.js` | Renderer 2D (v8) |
| `@pixi/tilemap` | Render tilemap efisien. Pastikan versinya kompatibel dengan PixiJS v8 sebelum dipakai |
| `howler` | Musik dan efek suara |
| `idb-keyval` | Penyimpanan key-value di IndexedDB |
| `zod` | Validasi skema data JSON dan data save |

### 5.2 Dev

```bash
bun add -d typescript vite vitest @types/howler @types/node \
  eslint @eslint/js typescript-eslint prettier
```

### 5.3 Alat Eksternal (tidak diinstal lewat bun)

| Alat | Fungsi |
|---|---|
| Tiled | Membuat peta `.tmj` |
| Aseprite (atau Piskel/LibreSprite) | Sprite dan animasi |
| Editor audio (pilihan kolaborator) | Musik dan SFX |

### 5.4 Catatan Aset Sprite

Aseprite mengekspor animasi sebagai `frameTags`, sedangkan PixiJS membaca spritesheet dengan field `animations`. Siapkan skrip kecil di `scripts/` yang mengonversi hasil ekspor, atau sepakati format ekspor dengan kolaborator (lihat langkah berikutnya di PRD).

### 5.5 Konfigurasi Dasar

**`tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "isolatedModules": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["vite/client"],
    "baseUrl": ".",
    "paths": { "@/*": ["src/*"] }
  },
  "include": ["src", "tests", "vite.config.ts"]
}
```

**`vite.config.ts`**

```ts
import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  base: './', // wajib agar jalan di itch.io (path relatif)
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: { target: 'es2022', sourcemap: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
```

## 6. Struktur Repositori

```
a-traveler-pledge/
├─ public/
│  └─ assets/
│     ├─ sprites/          # atlas .png + .json
│     ├─ tilesets/         # tileset .png
│     ├─ maps/             # *.tmj (dimuat per area, lazy)
│     ├─ ui/               # panel, ikon, bingkai dialog
│     ├─ fonts/            # font piksel
│     └─ audio/
│        ├─ music/
│        └─ sfx/
├─ src/
│  ├─ main.ts              # bootstrap Application dan Game
│  ├─ core/
│  │  ├─ Game.ts           # menyusun services, loop, scene manager
│  │  ├─ GameLoop.ts       # fixed timestep
│  │  ├─ Scene.ts          # interface Scene
│  │  ├─ SceneManager.ts   # stack scene
│  │  ├─ EventBus.ts       # event bus bertipe
│  │  ├─ Services.ts       # registry service
│  │  └─ GameClock.ts      # jam dalam game (siang-malam)
│  ├─ input/
│  │  ├─ InputManager.ts
│  │  ├─ TouchInputAdapter.ts # overlay joystick + tombol virtual sentuh
│  │  ├─ bindings.ts       # pemetaan tombol default
│  │  └─ InputBuffer.ts    # buffer input + timestamp tekan
│  ├─ assets/
│  │  ├─ AssetLoader.ts    # bundle per area
│  │  └─ manifest.ts
│  ├─ audio/
│  │  └─ AudioManager.ts
│  ├─ scenes/
│  │  ├─ BootScene.ts
│  │  ├─ MenuScene.ts
│  │  ├─ WorldScene.ts
│  │  ├─ PauseScene.ts
│  │  └─ DialogScene.ts
│  ├─ world/
│  │  ├─ AreaManager.ts    # muat/bongkar area, transisi
│  │  ├─ TiledMap.ts       # parser .tmj ke struktur internal
│  │  ├─ TileLayerView.ts  # render layer tile
│  │  ├─ Camera.ts
│  │  └─ TriggerZone.ts
│  ├─ ecs/
│  │  ├─ Entity.ts
│  │  ├─ World.ts          # penyimpan entity + query
│  │  └─ components/       # Transform, Collider, Health, Stamina,
│  │                       # Mover, Combatant, EnemyBrain, StatusHolder,
│  │                       # SpriteView, Interactable, Pickup, ...
│  ├─ entities/            # factory: createPlayer, createEnemy, ...
│  ├─ systems/
│  │  ├─ InputSystem.ts
│  │  ├─ PlayerControlSystem.ts
│  │  ├─ EnemyAISystem.ts
│  │  ├─ MovementSystem.ts
│  │  ├─ CollisionSystem.ts
│  │  ├─ CombatSystem.ts
│  │  ├─ StatusEffectSystem.ts
│  │  ├─ InteractionSystem.ts
│  │  ├─ QuestSystem.ts
│  │  ├─ GameTimeSystem.ts
│  │  ├─ CameraSystem.ts
│  │  └─ RenderSyncSystem.ts
│  ├─ combat/
│  │  ├─ AttackInstance.ts
│  │  ├─ ThreatEvaluator.ts   # inti jendela dodge/parry
│  │  ├─ DamageCalc.ts
│  │  └─ StatusEffects.ts
│  ├─ ai/
│  │  ├─ states/           # Idle, Patrol, Chase, Windup, Attack, ...
│  │  └─ astar.ts
│  ├─ game/                # state domain murni
│  │  ├─ PlayerState.ts
│  │  ├─ Bag.ts            # 3 slot, tumpukan 12
│  │  ├─ Equipment.ts      # slot khusus senjata, armor
│  │  ├─ QuestLog.ts
│  │  ├─ Journal.ts        # catatan dan jurnal
│  │  ├─ skills/
│  │  │  ├─ SkillProgression.ts
│  │  │  ├─ skillRules.ts
│  │  │  └─ SkillRuntime.ts
│  │  └─ FlagStore.ts
│  ├─ content/
│  │  ├─ schema.ts         # skema zod untuk semua JSON konten
│  │  └─ ContentRepository.ts
│  ├─ data/                # struktur data konten (JSON)
│  │  ├─ items.json
│  │  ├─ equipment.json
│  │  ├─ enemies.json
│  │  ├─ attacks.json
│  │  ├─ status-effects.json
│  │  ├─ skills.json
│  │  ├─ recipes.json
│  │  ├─ quests.json
│  │  ├─ notes.json
│  │  ├─ areas.json
│  │  ├─ combat.json
│  │  └─ dialogs/*.json
│  ├─ save/
│  │  ├─ SaveRepository.ts      # interface
│  │  ├─ LocalSaveRepository.ts # IndexedDB / localStorage
│  │  ├─ schema.ts              # skema zod SaveData
│  │  └─ migrations.ts
│  ├─ ui/
│  │  ├─ Hud.ts
│  │  ├─ skillIcons.ts
│  │  ├─ DialogBox.ts
│  │  ├─ BagPanel.ts
│  │  ├─ QuestLogPanel.ts
│  │  ├─ MenuPanel.ts
│  │  └─ widgets/
│  └─ utils/               # math, rect, pool, rng
├─ tests/                  # unit test (Vitest)
├─ scripts/                # konversi aset, utilitas build
├─ docs/                   # PRD, ARCHITECT.md, DESIGN.md, GDD.md
├─ index.html
├─ package.json
├─ bun.lock
├─ tsconfig.json
├─ vite.config.ts
├─ eslint.config.js
├─ .prettierrc
├─ .gitignore
├─ README.md
└─ CREDITS.md
```

**Aturan penempatan:**

- `public/assets/` untuk aset biner dan peta yang dimuat saat runtime (lazy per area).
- `src/data/` untuk JSON konten kecil yang di-bundle bersama kode dan divalidasi saat boot.
- Tidak ada import dari `scenes/`, `ui/`, atau `world/` (render) ke dalam `combat/`, `game/`, `content/`, `save/`.

---

## 7. Inti Engine: Loop, Scene, Service, Event

### 7.1 Game Loop (Fixed Timestep)

Logika berjalan di langkah tetap 1/60 detik, render mengikuti ticker PixiJS. Akumulator dibatasi agar tidak terjadi "spiral of death" saat tab tertunda.

```ts
// src/core/GameLoop.ts
export const STEP_MS = 1000 / 60;
const MAX_FRAME_MS = 250;

export class GameLoop {
  private acc = 0;
  constructor(
    private update: (dtSec: number) => void,
    private render: (alpha: number) => void,
  ) {}

  tick(deltaMs: number) {
    this.acc += Math.min(deltaMs, MAX_FRAME_MS);
    while (this.acc >= STEP_MS) {
      this.update(STEP_MS / 1000);
      this.acc -= STEP_MS;
    }
    this.render(this.acc / STEP_MS);
  }
}

// dipasang di Game.ts
// app.ticker.add((ticker) => loop.tick(ticker.deltaMS));
```

Semua waktu di logika (cooldown, jendela dodge/parry, durasi status) dihitung dari **waktu simulasi** (`simTimeMs`, bertambah `STEP_MS` tiap update), bukan `performance.now()`. Ini membuat perilaku konsisten dan mudah diuji.

### 7.2 Scene dan Scene Manager

Scene dikelola sebagai **tumpukan**. Scene paling atas menerima input. Scene di bawahnya bisa tetap dirender, dan bisa tetap di-update atau dibekukan tergantung bendera.

```ts
// src/core/Scene.ts
import type { Container } from 'pixi.js';

export interface Scene {
  readonly view: Container;
  /** true: scene di bawahnya tidak di-update (mis. menu jeda, dialog) */
  readonly blocksUpdate: boolean;
  /** true: scene di bawahnya tidak dirender (mis. menu utama) */
  readonly blocksRender: boolean;

  enter(params?: unknown): void | Promise<void>;
  exit(): void;
  pause?(): void;
  resume?(): void;
  update(dtSec: number): void;
  render?(alpha: number): void;
}
```

```ts
// src/core/SceneManager.ts (ringkas)
export class SceneManager {
  private stack: Scene[] = [];
  constructor(private root: Container) {}

  async push(scene: Scene, params?: unknown) {
    this.top()?.pause?.();
    this.stack.push(scene);
    this.root.addChild(scene.view);
    await scene.enter(params);
  }

  pop() {
    const s = this.stack.pop();
    if (!s) return;
    s.exit();
    this.root.removeChild(s.view);
    this.top()?.resume?.();
  }

  async replace(scene: Scene, params?: unknown) {
    while (this.stack.length) this.pop();
    await this.push(scene, params);
  }

  update(dtSec: number) {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      this.stack[i]!.update(dtSec);
      if (this.stack[i]!.blocksUpdate) break;
    }
  }

  top() { return this.stack[this.stack.length - 1]; }
}
```

Daftar scene:

| Scene | Peran | blocksUpdate | blocksRender |
|---|---|---|---|
| `BootScene` | Memuat bundle awal, validasi konten, tampilkan loading | ya | ya |
| `MenuScene` | Game baru, lanjutkan, pengaturan | ya | ya |
| `WorldScene` | Dunia permainan, HUD | ya | ya |
| `PauseScene` | Menu jeda, tas, quest log, pengaturan | ya | tidak |
| `DialogScene` | Kotak dialog dan monolog | ya | tidak |

### 7.3 Services (Service Registry)

Satu objek `Services` dibuat di `Game.ts` dan diteruskan ke scene lewat konstruktor (tanpa singleton global).

```ts
// src/core/Services.ts
export interface Services {
  bus: EventBus;
  assets: AssetLoader;
  audio: AudioManager;
  input: InputManager;
  content: ContentRepository; // data JSON tervalidasi
  save: SaveRepository;       // lokal sekarang, remote nanti
  clock: GameClock;           // jam dalam game
  flags: FlagStore;
}
```

### 7.4 Event Bus Bertipe

```ts
// src/core/EventBus.ts
export interface GameEvents {
  'enemy:killed':     { enemyId: string; defId: string };
  'item:picked':      { itemId: string; qty: number };
  'item:pickupFailed':{ itemId: string };       // tas penuh
  'item:used':        { itemId: string };
  'area:entered':     { areaId: string; first: boolean };
  'dialog:ended':     { dialogId: string };
  'note:collected':   { noteId: string };
  'player:perfectDodge': { enemiesSlowed: number };
  'player:parry':     { attackerId: string };
  'player:damaged':  { amount: number; source: 'enemy' };
  'skill:unlocked':  { skillId: string; level: number };
  'player:died':      {};
  'campfire:lit':     { areaId: string };
  'food:cooked':      { itemId: string };
  'save:written':     { slot: number };
}

export class EventBus {
  private handlers = new Map<keyof GameEvents, Set<(p: any) => void>>();

  on<K extends keyof GameEvents>(k: K, fn: (p: GameEvents[K]) => void) {
    (this.handlers.get(k) ?? this.handlers.set(k, new Set()).get(k)!).add(fn);
    return () => this.handlers.get(k)!.delete(fn); // fungsi unsubscribe
  }

  emit<K extends keyof GameEvents>(k: K, p: GameEvents[K]) {
    this.handlers.get(k)?.forEach((fn) => fn(p));
  }
}
```

Event dipicu di dalam update dan ditangani **sinkron**. Sistem yang bereaksi (misalnya `QuestSystem`) harus tidak memodifikasi koleksi yang sedang diiterasi pemicunya.

## 8. Entity dan Sistem

### 8.1 Entity dan Komponen (ECS-lite)

Entity adalah id + kumpulan komponen berupa data. Logika ada di sistem. `World` menyediakan query komponen.

```ts
// src/ecs/Entity.ts
export type EntityId = number;

export interface Entity {
  id: EntityId;
  tags: Set<string>;          // 'player', 'enemy', 'pickup', ...
  components: Map<string, unknown>;
}

// contoh penggunaan
const e = world.create(['enemy']);
world.add(e, 'transform', { x: 120, y: 80, facing: 'down' });
world.add(e, 'health', { hp: 20, max: 20 });
world.add(e, 'combatant', { atk: 4, def: 1, team: 'demon' });
```

Komponen inti:

| Komponen | Isi |
|---|---|
| `transform` | posisi, arah hadap |
| `mover` | kecepatan dasar, vektor gerak, knockback aktif |
| `collider` | AABB tubuh (blocking), hurtbox |
| `health`, `stamina` | nilai dan maksimum |
| `combatant` | atk, def, tim, status serangan |
| `statusHolder` | daftar status aktif (slow, poison) |
| `enemyBrain` | definisi musuh, state AI, target |
| `interactable` | tipe interaksi (campfire, note, pintu) |
| `pickup` | item dan jumlah di dunia |
| `spriteView` | referensi ke `AnimatedSprite` (satu-satunya komponen yang memegang objek PixiJS) |

### 8.2 Urutan Sistem per Tick

Urutan tetap, agar hasil deterministik:

| # | Sistem | Tugas |
|---|---|---|
| 1 | `InputSystem` | Baca snapshot input dan isi `InputBuffer` (dengan timestamp tekan) |
| 2 | `GameTimeSystem` | Majukan jam dalam game, picu perubahan siang/malam |
| 3 | `PlayerControlSystem` | State machine pemain: gerak, serang, dash/dodge, parry, pakai item |
| 4 | `EnemyAISystem` | State machine musuh, pilih target, jadwalkan serangan |
| 5 | `StatusEffectSystem` | Hitung efek aktif (slow, poison), kurangi durasi, terapkan tick |
| 6 | `MovementSystem` | Terapkan kecepatan (dengan pengali status) dan knockback |
| 7 | `CollisionSystem` | Selesaikan tabrakan dengan tile dan entity solid |
| 8 | `CombatSystem` | Majukan fase serangan, evaluasi hitbox vs hurtbox, hitung damage |
| 9 | `InteractionSystem` | Pickup, interaksi (api unggun, catatan, pintu), trigger zone |
| 10 | `QuestSystem` | Proses event dan perbarui tujuan quest |
| 11 | `CameraSystem` | Ikuti pemain, batasi di tepi peta |
| 12 | `RenderSyncSystem` | Salin transform ke `spriteView`, urutkan z berdasarkan y, ganti animasi |

`CombatSystem` berjalan **setelah** gerakan dan tabrakan supaya posisi yang dipakai untuk menilai kena atau tidak sudah final pada tick tersebut.

## 9. Dunia, Peta, dan Rendering

### 9.1 Area dan Peta

5 area, masing-masing satu file `.tmj` yang dimuat lazy:

| `areaId` | Isi | `safe` |
|---|---|---|
| `guild` | Prolog: guild petualang, NPC manusia | tidak |
| `forest` | Prolog: hutan, misi berburu slime, portal terbuka | tidak |
| `demon_1` | Dunia iblis, area berbahaya 1 | tidak |
| `demon_2` | Dunia iblis, area berbahaya 2 dengan dungeon kecil dan boss mini | tidak |
| `cave` | Tempat aman, api unggun, save dan istirahat | **ya** |

Perpindahan area ditangani `AreaManager`: tampilkan fade out, bongkar area lama (hancurkan view, lepaskan texture bundle), muat area baru, taruh pemain di `spawn` yang dituju, fade in.

### 9.2 Konvensi Layer Tiled

| Layer | Tipe | Fungsi |
|---|---|---|
| `ground` | tile | Lantai dasar |
| `decor` | tile | Dekorasi di bawah entity |
| `collision` | tile | Tile solid (tidak dirender, hanya data) |
| `above` | tile | Objek yang menutupi pemain (tajuk pohon, atap) |
| `objects` | object | Spawn, pintu, trigger, musuh, catatan, api unggun, peti |

Tipe objek pada layer `objects`:

| `type` | Properti | Fungsi |
|---|---|---|
| `spawn` | `id` | Titik muncul pemain |
| `door` | `toArea`, `toSpawn` | Pindah area |
| `trigger` | `event` | Memicu event (mis. dialog, portal) |
| `enemy_spawn` | `enemyId`, `respawn` | Titik muncul musuh |
| `note` | `noteId` | Catatan atau jurnal yang bisa dipungut |
| `campfire_spot` | - | Tempat api unggun bisa dinyalakan (hanya di area `safe`) |
| `chest` | `lootTable` | Peti |

### 9.3 Hierarki Container PixiJS

```
stage
└─ SceneManager.root
   └─ WorldScene.view
      ├─ worldLayer
      │  ├─ groundLayer      (TileLayerView ground + decor)
      │  ├─ entityLayer      (sortableChildren, zIndex = y)
      │  └─ aboveLayer       (TileLayerView above)
      ├─ lightingOverlay     (siang/malam, tint dan alpha)
      └─ uiLayer             (HUD: HP, stamina, jam, 3 slot tas, cooldown dodge)
```

- `entityLayer.sortableChildren = true`, `zIndex` diisi dari posisi y kaki entity oleh `RenderSyncSystem`.
- Kamera menggeser `worldLayer`. Posisi dibulatkan ke piksel agar tidak shimmer.
- Overlay siang/malam adalah satu `Graphics` atau `Sprite` penuh layar dengan warna dan alpha dari kurva jam dalam game.

### 9.4 Culling dan Performa

- Render tile hanya untuk area yang terlihat kamera (chunk, mis. 16x16 tile).
- Gabungkan layer statis (`ground`, `decor`) per chunk; layer `above` dipisah agar bisa mengurutkan terhadap entity.
- **Object pooling** untuk efek hit, angka damage, dan proyektil.
- Hindari alokasi di dalam loop update (jangan membuat objek/array baru tiap tick pada jalur panas).
- Atlas sprite maksimal 2048x2048, gabungkan sprite yang sering tampil bersamaan.

### 9.5 Pemuatan Aset

```ts
// src/assets/manifest.ts (bentuk umum)
export const manifest = {
  bundles: [
    { name: 'boot',  assets: [{ alias: 'ui', src: 'assets/ui/ui.json' }] },
    { name: 'core',  assets: [{ alias: 'player', src: 'assets/sprites/player.json' }] },
    { name: 'area:guild', assets: [/* tileset, peta, sprite NPC */] },
    { name: 'area:cave',  assets: [/* ... */] },
  ],
};
// Assets.init({ manifest }); await Assets.loadBundle('area:cave');
```

Bundle `boot` dan `core` dimuat di `BootScene`. Bundle `area:*` dimuat saat memasuki area dan dibongkar saat meninggalkannya.

### 9.6 Lapisan UI, HUD, dan Panel (M6)

UI adalah lapisan presentasi murni: tidak ada logika game di dalamnya. Token, ukuran, dan metrik bersama ada di `src/ui/tokens.ts`; komponen bersama di `src/ui/primitives.ts`.

- **Token:** canvas `#0B0F0D`, surface `#101A16`, fg `#E6F2EA`, metadata `#9CB5A6`, on-accent/on-danger `#101A16`, accent `#F2C14E`, danger `#E2654F`, border muted `#6B8577`, world `#1D2D24`, world-alt `#2A4234`, world-deep `#141F19`. Radius sudut 0 di semua tempat. Tipografi: display 16, body 14, meta 12, micro 10 (nama keluarga font masih placeholder A-02, lihat `CREDITS.md`).
- **HUD** (`src/ui/HudView.ts`) adalah turunan `Container` yang dipasang di atas `WorldView` dan di-refresh setiap frame dari `WorldScene`. Nilai tampilannya dihitung oleh `src/ui/hudModel.ts` (murni, teruji tanpa PixiJS), jadi HUD bisa diuji headless. Posisi: dua bar vital kiri-atas, chip jam kanan-atas, tiga slot tas kiri-bawah, chip pasif lifesteal kanan-bawah di atas indikator dodge (hanya tampil bila senjata punya `lifesteal`; teks `♥ LIFESTEAL <n>% · <m>/dtk` dan menyala hijau saat heal baru terjadi), indikator dodge kanan-bawah, prompt interaksi di tengah-bawah, toast di tengah.
- **Overlay** memakai `src/scenes/UiScene.ts`: `blocksRender = false` + dim overlay agar dunia tetap terlihat di belakang panel; pemanggil memasang `onCloseRequest` untuk menutup panel.
- **Teks HUD yang bergantung status** selalu memakai kata + glyph selain warna (mis. `KRITIS`, `KURANG`, `HABIS`, `DODGE SIAP`, `BARU TERPAKAI`, `⊘`/`◇`/`◆`/`✓`, `⚠`/`i`), sesuai `DESIGN.md` §9.
- **Screen shake** (`src/ui/screenShake.ts`) adalah fungsi murni berdasarkan waktu simulasi dan hanya diterapkan sebagai offset piksel `WorldView`; HUD, panel, dan telegraph tidak ikut bergerak. Mode "kurangi guncangan" menyisakan `REDUCED_SHAKE_FACTOR` = 0.25 dari amplitudo, bukan 0.
- **Prompt interaksi** memetakan jenis interactable ke label Indonesia (`Bicara`, `Pintu`, `Periksa`, `Baca catatan`, `Buka peti`, `Api Unggun`, `Ambil`) dan kasus terkunci memakai `⊘ Pintu terkunci — butuh kunci`.
- **Boss HP bar** tersedia sebagai komponen HUD (`bossHudModel`) tetapi belum dipasang karena konten boss MVP belum ada; pasang `HudModel.boss` saat boss mini masuk (M8.2).
- **Simpan/Muat** sengaja tidak ditampilkan sebagai aksi aktif di M6: baris pause/inventory diberi label eksplisit (`⊘ Simpan — M7`) hingga M7 selesai.
- **Skill aktif (lima jurus):** domain murni di `src/game/skills/` (`SkillProgression`, `skillRules`, `SkillRuntime`) berbasis `src/data/skills.json`; satu slot aktif dipasang lewat panel Kemampuan; aksi input `skill` melancarkan aktivasi ke arah hadap pemain (4 arah, model yang sama dengan serangan). `SkillRuntime` murni waktu-simulasi: `plan()` tidak memutasi state, buff/state dipasang saat konfirmasi aktivasi, dan cooldown Iron Stand baru dimulai saat window tahan selesai (burst). Ikon skill SVG duotone (`src/ui/skillIcons.ts`) dipakai HUD/panel/tombol sentuh; batas Pixi: domain skill tanpa import Pixi, ikon SVG hanya di lapisan UI.

## 10. Input

### 10.1 Aksi dan Tombol Default

| Aksi | Tombol default | Catatan |
|---|---|---|
| `move_*` | WASD / panah | 4 arah |
| `attack` | J (atau Z) | Sekaligus **parry** bila waktunya tepat |
| `dash` | K (atau Space) | Sekaligus **dodge** bila waktunya tepat |
| `interact` | E / Enter | NPC, catatan, api unggun, pintu; Enter agar menu bisa dinavigasi penuh dengan keyboard |
| `use_item` | 1, 2, 3 | Pakai item di slot tas |
| `bag` | B | Buka tas |
| `equipment` | I | Buka menu perlengkapan |
| `skill` | Q | Skill aktif terpasang (satu slot) |
| `pause` | Esc | Menu jeda |

Semua tombol bisa dipetakan ulang lewat pengaturan (disimpan di data pengaturan, bukan di save permainan). Gamepad opsional lewat Gamepad API dengan pemetaan aksi yang sama.

Kompatibilitas pengaturan lama: data `bindings` yang tersimpan sebelum aksi `equipment` ada tidak memiliki kunci tersebut, sehingga `sanitizeSettings` menganggapnya tidak lengkap dan mengembalikan seluruh binding ke default baru (`bag` = B, `equipment` = I). Ini disengaja agar pengguna lama tidak terjebak dengan `bag` di I yang kini dipakai `equipment`; volume dan preferensi lain tetap dipertahankan. Perubahan berikutnya: ketika aksi baru (`skill`) hilang dari data yang tersimpan, `sanitizeSettings` mengisi default untuk aksi baru itu saja dan mempertahankan binding kustom untuk aksi yang sudah ada.

Remapping memakai capture mentah (`KeyboardInputAdapter.captureNextKey()`): tombol yang ditangkap tidak ikut memicu aksi game, dan setiap `KeyboardEvent.code` bisa dipetakan (termasuk tombol yang belum ter-binding). Bentrokan ditolak di lapisan pengaturan, bukan ditimpa diam-diam.

### 10.2 Input Buffer dan Timestamp

Setiap penekanan tombol aksi dicatat dengan **timestamp simulasi saat ditekan**. Dua tujuan:

1. **Buffer** pendek (sekitar 100 ms) agar penekanan tepat sebelum aksi tersedia tidak hilang.
2. **Penilaian jendela dodge/parry memakai timestamp tekan, bukan waktu eksekusi.** Penekanan dinilai berdasarkan kapan pemain menekan, sehingga buffer tidak bisa menguntungkan atau merugikan jendela waktu secara tidak adil.

```ts
// src/input/InputBuffer.ts (bentuk umum)
export interface BufferedPress {
  action: 'attack' | 'dash';
  pressedAtMs: number; // waktu simulasi saat ditekan
  consumed: boolean;
}
```

### 10.3 Kontrol Sentuh (Mobile)

Kontrol sentuh adalah sumber input tambahan di lapisan presentasi; aksi game tetap sama dengan keyboard.

- **Modul:** `src/input/TouchInputAdapter.ts` membuat overlay DOM `#touch-controls` di `document.body`. Gaya dan posisinya ada di `index.html` (fixed, `pointer-events: none` di akar, `auto` di kontrol, `touch-action: none`, `env(safe-area-inset-*)`). `main.ts` memasang adapter setelah `InputManager` dibuat.
- **Tampil/sembunyi:** `isMobileTouch()` bernilai true hanya bila `matchMedia('(pointer: coarse)')` cocok (pointer utama sentuh — hp/tablet). `ontouchstart` dan `navigator.maxTouchPoints` tidak dipakai lagi, sehingga desktop dengan layar sentuh tetap bernilai false dan overlay tetap disembunyikan di sana. Overlay hanya tampil sejak konstruksi adapter di perangkat mobile; listener global `pointerdown` dihapus, jadi sentuhan di desktop tidak lagi memunculkan HUD virtual.
- **Joystick:** satu pointer joystick dengan pointer capture agar seret tetap terlacak. `joystickActions(dx, dy)` memetakan offset ke `move_left/right/up/down` dengan deadzone 10 px, termasuk diagonal. Tuas dibatasi 30% lebar joystick. Aksi disuntik sekali saat arah berubah (`injectPress`) dan dilepas saat arah berubah atau pointer berakhir. Dengan begitu `down()` tetap true untuk gerak dunia, sedangkan `wasPressed()` hanya sekali per tekan untuk menu/dialog.
- **Tombol:** Serang → `attack`, Dash → `dash`, Interaksi → `interact`, Item 1–3 → `use_item_1/2/3`, Tas → `bag`, Jeda → `pause`. Setiap pointer dicatat di peta per-pointer; `pointerdown` memanggil `injectPress`, lalu `pointerup`/`pointercancel`/`lostpointercapture` memanggil `release`. Beberapa pointer bisa menekan tombol berbeda bersamaan (mis. joystick + Dash). Bila dua jari menahan tombol yang sama, aksi baru dilepas setelah jari terakhir mengangkat. Klik mouse selain tombol kiri diabaikan.
- **Jumlah item cepat:** `TouchInputAdapter.setQuickSlots(slots)` memperbarui tombol Item 1–3 dari slot tas: label menjadi `Item n ×qty`, kelas `is-empty` ditambahkan saat slot kosong (diredupkan lewat CSS), dan `aria-label` menyebut jumlah atau "kosong". Tulisan hanya ditulis ulang saat jumlah berubah (tanda tangan `qty` disimpan). `Services.touch` (diisi `main.ts`) menjadi sambungannya: `WorldScene.syncTouchSlots()` dipanggil dari `updateHud()` dan dari `PausePanel.rebuild()` agar jumlah ikut berubah saat item dipakai atau dibuang dari panel tas; `WorldScene.exit()` mengosongkannya kembali. Di menu utama tombol tampil redup karena tidak ada tas aktif.
- **Reset:** `resetAll()` melepas semua aksi, kelas visual, dan posisi tuas saat window `blur`, saat `visibilitychange` menjadi `hidden`, dan saat `destroy()`. `destroy()` juga melepas listener dan elemen overlay.
- **Alur per layar:** semua layar memakai aksi yang sama tanpa jalur khusus sentuh:
  - `MenuScene` dan `SettingsView`: joystick `move_up/down` memindah fokus, `move_left/right` mengubah nilai, `interact` mengonfirmasi, `pause` kembali dari submenu.
  - `DialogScene`: `interact` mempercepat/melanjutkan dialog dan memilih jawaban; `move_up/down` memindah pilihan. `pause`, `bag`, `attack`, dan `dash` diabaikan selama dialog.
  - `UiScene` + `PausePanel`: `pause` menutup panel atau kembali dari submenu; `interact` menekan tombol fokus; `bag` membuka/menutup tas dan `equipment` membuka/menutup perlengkapan (keduanya diabaikan pada mode `campfire` dan diteruskan ke `SettingsView` pada mode `settings`).
  - `WorldScene`: joystick memakai `down('move_*')`, `attack`/`dash` masuk `InputBuffer`, `interact` membuka interaksi, `use_item_1/2/3` memakai item tas slot 1–3 sambil tetap bisa bergerak, dan `bag`/`equipment`/`pause` membuka panel.
- **Pengaturan di perangkat sentuh:** `SettingsView` memakai `isMobileTouch()` untuk menyembunyikan baris "Petakan Ulang Tombol" dan menampilkan petunjuk sentuh. Data `bindings` tetap tersimpan; keyboard eksternal tetap memakai binding tersebut.

---

## 11. Sistem Combat

### 11.1 Aturan dari PRD (ringkasan)

| Aksi | Aturan |
|---|---|
| Serang | Tombol `attack`, serangan jarak dekat dengan arah hadap |
| Dash | Tombol `dash`: bergerak cepat beberapa langkah, tanpa kebal, ada cooldown dan biaya stamina |
| Dodge sempurna | Tombol `dash` yang ditekan di jendela waktu tepat sebelum serangan musuh mengenai tubuh: menghindar tanpa damage, **semua musuh yang sedang bertarung dengan Regara** melambat **80%** selama **2 detik**. Efek tidak bisa ditumpuk. **Cooldown 15 detik** |
| Selama cooldown dodge | Tombol `dash` tetap menjadi dash biasa meski kondisi dodge sempurna terpenuhi |
| Parry | Tombol `attack` yang ditekan di jendela waktu tepat sebelum serangan musuh mengenai tubuh. Musuh yang serangannya kena parry terkena **knockback** serta menerima **riposte** (damage normal + 30% bonus). Jendela **sempit** (menantang) |
| Serangan musuh | Semua serangan punya aba-aba (windup) yang jelas agar adil untuk di-dodge dan di-parry |

### 11.2 Konfigurasi `combat.json`

Semua angka waktu dan kekuatan ada di data, bukan di kode, agar mudah dituning saat playtest. Nilai di bawah adalah **nilai awal**.

```json
{
  "dash": {
    "distancePx": 48,
    "durationMs": 120,
    "staminaCost": 20,
    "cooldownMs": 400
  },
  "perfectDodge": {
    "windowMs": 160,
    "iframesMs": 350,
    "cooldownMs": 15000,
    "slow": { "statusId": "slow", "durationMs": 2000 }
  },
  "parry": {
    "windowMs": 120,
    "knockbackPx": 64,
    "enemyStaggerMs": 600,
    "damageBonus": 0.3
  },
  "damage": { "variance": 0.1 },
  "inputBufferMs": 100
}
```

### 11.3 Model Serangan

Setiap serangan (pemain maupun musuh) memakai alur yang sama: **windup → active → recovery**. Hitbox dikunci di awal windup.

```ts
// src/combat/AttackInstance.ts
export type AttackPhase = 'windup' | 'active' | 'recovery' | 'cancelled';

export interface AttackDef {
  id: string;
  windupMs: number;
  activeMs: number;
  recoveryMs: number;
  power: number;                 // ditambahkan ke atk pemilik
  knockbackPx: number;
  hitbox: { w: number; h: number; reach: number }; // persegi di depan pemilik
  telegraph: 'flash' | 'line';   // bentuk aba-aba visual lama
  telegraphStyle?: 'basic' | 'sweep' | 'slam' | 'lunge' | 'nova' | 'eruption'; // gaya gambar; basic = kotak merah generik
  shape?: 'forward' | 'ring' | 'targeted'; // forward (default), ring di sekitar pemilik, targeted di posisi target
  range?: number;                // jarak maksimum pemicu; fallback ke attackRange musuh
  statusOnHit?: {                // status yang diterapkan target saat serangan mengenai
    id: string;                  // id StatusEffectDef
    chance?: number;             // 0..1, default 1
    durationMs?: number;         // override durasi status
  };
}

export interface AttackInstance {
  id: number;
  ownerId: EntityId;
  ownerTeam: 'player' | 'demon' | 'human';
  defId: string;
  phase: AttackPhase;
  startedAtMs: number;
  hitAtMs: number;               // startedAtMs + windupMs
  hitbox: Rect;                  // koordinat dunia, dikunci di awal windup
  alreadyHit: Set<EntityId>;     // satu serangan kena satu target satu kali
}
```

### 11.3a Telegraf Bos dan Jendela Aman

Lima serangan bos memakai `telegraphStyle` berbeda: `sweep` (panah maju, oranye), `slam` (kotak ganda + silang, merah), `lunge` (jalur putus-putus + panah, biru), `nova` (lingkaran konsentris + sudut, ungu), dan `eruption` (diamond + bidikan mengecil, kuning). Pola bentuk berbeda, jadi tidak hanya bergantung pada warna. Musuh biasa tanpa `telegraphStyle` memakai gaya `basic` (kotak merah).

Setiap telegraf punya dua fase visual: windup (pola berdenyut) dan active (kotak putih terang). Indikator cincin hijau dan label `AMAN!` sudah dihapus agar tidak membingungkan pemain. Jendela aman tetap dihitung di domain: berakhir saat `attackCooldownUntilMs`, yaitu `recoveryMs + ENEMY_ATTACK_GAP_MS` (250 ms); logika murni `enemySafeWindowMs` dan `isEnemySafeWindow` ada di `src/combat/EnemyAttack.ts`. Gambar telegraf ada di `src/ui/TelegraphView.ts`. Progres animasi telegraf memakai durasi windup serangan aktif (`hitAtMs - startedAtMs`), jadi tetap akurat saat serangan dipercepat.

### 11.3b Fase Enrage Bos dan Gerbang Arena

Aturan fase bos ada di modul murni `src/combat/BossPhase.ts`. Bos dengan `enrage` di `enemies.json` (Penjaga Reruntuhan: `hpThreshold: 0.3`, `attackSpeedMult: 3`, `gapMs: 250`) baru enraged bila HP tersisa **di bawah** 30% HP maksimum (`isEnragedHp`). Di fase normal, urutan serangan linear mengikuti daftar `attacks` (1-2-3-4-5 lalu kembali ke 1) dengan kecepatan dan jeda normal. Di fase enraged, `nextAttackIndex` mengacak urutan pola yang ada per siklus (setiap pola muncul sekali per siklus, tanpa mengulang sebelum semua terpakai), `scaledAttackTiming` membagi windup/active/recovery dengan 3, dan jeda antarserangan menjadi 250 ms. `peekAttackIndex` dipakai untuk mengecek jangkauan pemicu serangan berikutnya. Saat enraged pertama kali aktif, `WorldScene` menampilkan toast peringatan.

Gerbang `gate_boss` ditutup oleh `updateBossGate` saat bos aktif (sedang bertarung atau sudah terluka) dan pemain sudah melewati baris tile gerbang (`shouldCloseBossGate`), sehingga pemain tidak bisa keluar arena; gerbang terbuka lagi saat bos dikalahkan atau tidak aktif. Definisi tile gerbang disimpan di `gateDefs`, dan `setGateClosed` mengatur tile solid beserta gambarnya. Sebelum gerbang terbuka dan Regara masuk arena, bos dorman (`isBossDormant`): tetap di posisi spawn, tidak mengejar, tidak menyerang, dan bar HP bos tidak tampil.

Saat bos dikalahkan, `WorldScene` menjalankan cutscene singkat: kilat layar + judul `PENJAGA RERUNTUHAN DIKALAHKAN` (1100 ms), lalu dialog `dlg_boss_defeated` dari `world.json`; input pemain dibekukan selama cutscene. Efek tebasan pemain memakai `slashColor` dari equipment (busur di `slashFxG`), dan suara tebasan memakai `attackSfx` (default `sfx_attack` untuk pedang pinjaman guild, `sfx_slash_iron` untuk Pedang Besi, `sfx_slash_warden` untuk Pedang Penjaga). Game baru dimulai tanpa senjata; efek dialog `giveEquipment` pada node `mission` di `dlg_guildmaster` memberi dan memasang `equip_rusty_sword`. Tanpa senjata, `handleAttackPress` menolak serangan/parry dan tombol sentuh Serang dinonaktifkan lewat `TouchInputAdapter.setAttackEnabled`.

### 11.4 Penilaian Jendela Dodge dan Parry

Dodge sempurna dan parry sama-sama menjawab: *apakah ada serangan musuh yang akan mengenai pemain dalam W milidetik setelah tombol ditekan?* Fungsi ini murni, tanpa PixiJS.

```ts
// src/combat/ThreatEvaluator.ts
export interface Threat {
  attack: AttackInstance;
  msUntilHit: number;
}

export function queryThreats(
  attacks: Iterable<AttackInstance>,
  targetHurtbox: Rect,
  targetTeam: AttackInstance['ownerTeam'],
  pressedAtMs: number,   // timestamp tekan, bukan waktu eksekusi
  windowMs: number,
): Threat[] {
  const out: Threat[] = [];
  for (const a of attacks) {
    if (a.phase !== 'windup' || a.ownerTeam === targetTeam) continue;
    const msUntilHit = a.hitAtMs - pressedAtMs;
    if (msUntilHit < 0 || msUntilHit > windowMs) continue;
    if (!intersects(a.hitbox, targetHurtbox)) continue;
    out.push({ attack: a, msUntilHit });
  }
  return out;
}
```

Catatan desain:

- Jendela dihitung **mundur dari `hitAtMs`**. Menekan terlalu dini (di luar `windowMs`) tidak dihitung, menekan setelah serangan aktif sudah terlambat.
- Parry memakai `windowMs` lebih sempit daripada dodge sempurna, sesuai PRD (parry menantang).
- Posisi pemain yang dipakai adalah posisi saat tombol diproses. Untuk MVP ini cukup, dan bisa dipertajam dengan menyimpan posisi saat tombol ditekan bila diperlukan.

### 11.5 Alur Dash dan Dodge (Satu Tombol)

```ts
// src/systems/PlayerControlSystem.ts (inti)
function onDashPress(p: PlayerCtx, press: BufferedPress) {
  const t = press.pressedAtMs;
  if (!p.canAct() || p.dashReadyAtMs > t || p.stamina < cfg.dash.staminaCost) return;

  const threats = queryThreats(
    combat.attacks, p.hurtbox, 'player', t, cfg.perfectDodge.windowMs,
  );
  const perfect = threats.length > 0 && t >= p.perfectDodgeReadyAtMs;

  p.startDash(cfg.dash);                 // gerak beberapa langkah
  p.stamina -= cfg.dash.staminaCost;
  p.dashReadyAtMs = t + cfg.dash.cooldownMs;

  if (!perfect) return;                  // dash biasa: tanpa kebal

  p.iframesUntilMs = t + cfg.perfectDodge.iframesMs;
  p.perfectDodgeReadyAtMs = t + cfg.perfectDodge.cooldownMs;

  const engaged = enemyAI.engagedEnemies(p.id);
  for (const e of engaged) {
    status.apply(e, cfg.perfectDodge.slow.statusId, {
      durationMs: cfg.perfectDodge.slow.durationMs,
    });
  }
  bus.emit('player:perfectDodge', { enemiesSlowed: engaged.length });
}
```

**Definisi "musuh yang sedang bertarung dengan Regara" (engaged):** musuh dengan `target == pemain` dan state AI di salah satu dari `Chase`, `Windup`, `Attack`, `Recover`, `Stagger`. Ini **bukan satu peta penuh** dan bukan sekadar radius tetap.

**Slow tidak bisa ditumpuk:** definisi status `slow` memakai `stack: "ignore"`. Jika musuh sudah punya `slow`, pemanggilan berikutnya diabaikan. Karena cooldown (15 detik) lebih panjang dari durasi (2 detik), tumpang tindih dari sumber yang sama tidak terjadi, dan aturan ini menjaga bila ada sumber slow lain di masa depan.

**Efek slow** di MVP: pengali kecepatan gerak 0.2 (melambat 80%). Opsi `affectsAttackTiming` di data status **aktif** untuk `paralyze`: Regara tidak bisa bergerak maupun menyerang selama status itu berlangsung (nilai awal 1,2 detik, dipakai serangan boss — lihat 11.8).

### 11.6 Alur Serang dan Parry (Satu Tombol)

```ts
function onAttackPress(p: PlayerCtx, press: BufferedPress) {
  const t = press.pressedAtMs;
  if (!p.canAct()) return;

  const threats = queryThreats(
    combat.attacks, p.hurtbox, 'player', t, cfg.parry.windowMs,
  );

  if (threats.length > 0) {
    for (const { attack } of threats) {
      attack.phase = 'cancelled';                       // serangan dibatalkan
      combatSys.knockback(attack.ownerId, p.pos, cfg.parry.knockbackPx);
      enemyAI.stagger(attack.ownerId, cfg.parry.enemyStaggerMs);
      // riposte: damage normal + bonus (cfg.parry.damageBonus)
      const base = calcDamage(p.atk(), enemy.def.def, rng, cfg.damage.variance);
      const riposte = parryRiposte(base, cfg.parry.damageBonus);
      enemy.hp -= riposte;
      bus.emit('player:parry', { attackerId: String(attack.ownerId) });
    }
    return;                                              // parry menggantikan serangan biasa
  }
  combatSys.startAttack(p.id, p.weaponAttackId, t);      // serangan biasa
}
```

### 11.7 Damage dan Knockback

```ts
// src/combat/DamageCalc.ts
export function calcDamage(atk: number, def: number, rng: Rng, variance: number) {
  const base = Math.max(1, atk - def);                   // rumus PRD
  const factor = 1 + (rng.next() * 2 - 1) * variance;    // variasi kecil
  return Math.max(1, Math.round(base * factor));
}

// src/combat/DamageCalc.ts
export function parryRiposte(baseDamage: number, bonus: number): number {
  return Math.max(1, Math.round(baseDamage * (1 + bonus))); // base + bonus (misal 0.3 = +30%)
}
```

- `atk` pemain = stat dasar + bonus level + bonus senjata. `def` = stat dasar + bonus armor.
- Knockback: vektor dari penyerang ke target dikali kekuatan, diterapkan sebagai kecepatan sementara yang meluruh dalam sekitar 150 ms dan tetap tunduk pada collision.
- Entity dengan `iframesUntilMs > simTimeMs` tidak menerima damage.
- Satu `AttackInstance` hanya mengenai satu target satu kali (`alreadyHit`).

### 11.8 Status Effect

Status didefinisikan di `status-effects.json` dan dikelola `StatusEffectSystem`.

```ts
export interface StatusEffectDef {
  id: string;
  kind: 'modifier' | 'dot';
  stack: 'ignore' | 'refresh';
  durationMs: number;
  speedMult?: number;     // modifier: pengali kecepatan gerak; 0 = berhenti total
  tickMs?: number;        // dot: interval tick
  tickDamage?: number;    // dot: damage per tick
  affectsAttackTiming?: boolean; // true = aksi (serang/dash) pemain ikut terhenti
}
```

```json
[
  { "id": "slow",   "kind": "modifier", "stack": "ignore",  "durationMs": 2000, "speedMult": 0.2, "affectsAttackTiming": false },
  { "id": "poison", "kind": "dot",      "stack": "refresh", "durationMs": 8000, "tickMs": 1000, "tickDamage": 2 },
  { "id": "paralyze", "kind": "modifier", "stack": "ignore", "durationMs": 1200, "speedMult": 0, "affectsAttackTiming": true }
]
```

`poison` dipakai oleh daging mentah (lihat bagian 12). `paralyze` diterapkan serangan boss lewat `statusOnHit` di `attacks.json` (lihat 11.5). Angka di atas adalah nilai awal untuk dituning.

### 11.9 State Machine

**Pemain.** Dodge sempurna adalah varian state `Dash` (flag `perfect`) dan parry adalah varian state `Attack` (flag `parry`), bukan state baru.

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Move: ada input gerak
  Move --> Idle: tidak ada input
  Idle --> Attack: tekan attack
  Move --> Attack: tekan attack
  Idle --> Dash: tekan dash
  Move --> Dash: tekan dash
  Attack --> Idle: recovery selesai
  Dash --> Idle: durasi selesai
  Idle --> Hurt: kena damage
  Move --> Hurt: kena damage
  Attack --> Hurt: kena damage
  Hurt --> Idle: stun selesai
  Hurt --> Dead: HP 0
  Dead --> [*]
```

**Musuh.** State apa pun menuju `Dead` saat HP habis.

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Patrol: timer patrol
  Patrol --> Idle: sampai titik
  Idle --> Chase: pemain di radius aggro
  Patrol --> Chase: pemain di radius aggro
  Chase --> Windup: dalam jangkauan serang
  Windup --> Attack: windup selesai
  Windup --> Stagger: kena parry
  Attack --> Recover: active selesai
  Recover --> Chase: recovery selesai
  Chase --> Idle: pemain terlalu jauh
  Stagger --> Chase: stagger selesai
  Dead --> [*]
```

### 11.10 Kematian Pemain

Saat HP pemain habis: state `Dead`, emit `player:died`, tampilkan layar kalah. Perilaku setelahnya (muat save terakhir atau muncul ulang di titik tertentu) belum ditetapkan di PRD, lihat bagian 19.

## 12. Makanan, Inventori, dan Catatan

### 12.1 Tas (Bag)

- **3 slot**, satu jenis item bisa ditumpuk hingga **12** (`stackMax` dari definisi item, item quest `stackMax = 1`).
- Menambah item: isi tumpukan yang ada dulu, lalu slot kosong. Fungsi mengembalikan **jumlah yang berhasil disimpan**.
- **Tas penuh:** tidak terjadi apa-apa selain item tidak tersimpan. Item tetap di dunia, hanya jumlah yang tersimpan yang dikurangi dari pickup.

```ts
// src/game/Bag.ts
export type BagSlot = { itemId: string; qty: number } | null;

export class Bag {
  readonly slots: [BagSlot, BagSlot, BagSlot] = [null, null, null];
  constructor(private stackMaxOf: (itemId: string) => number) {}

  /** @returns jumlah yang berhasil disimpan (0 jika tas penuh) */
  add(itemId: string, qty: number): number {
    const max = this.stackMaxOf(itemId);
    let left = qty;
    for (const s of this.slots) {
      if (s && s.itemId === itemId && s.qty < max) {
        const put = Math.min(max - s.qty, left);
        s.qty += put; left -= put;
      }
    }
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      if (this.slots[i] === null) {
        const put = Math.min(max, left);
        this.slots[i] = { itemId, qty: put }; left -= put;
      }
    }
    return qty - left;
  }

  remove(index: number, qty = 1) { /* kurangi, kosongkan slot jika 0 */ }
}
```

### 12.2 Equipment

Senjata dan armor **bukan item tas**. Keduanya punya definisi sendiri (`equipment.json`) dan **slot khusus**, tidak memakai 3 slot tas.

```ts
export interface Equipment { weapon: string | null; armor: string | null; }
```

Stat akhir pemain = stat dasar + bonus level + bonus equipment. Senjata juga bisa punya `lifesteal` (fraksi 0..1): damage yang ditimbulkan ke musuh memulihkan `max(1, round(damage * lifesteal))` HP lewat `lifestealHeal` di `DamageCalc`. Saat heal berhasil, `WorldScene` menampilkan teks `+N HP` hijau, cincin pulse 240 ms, dan lima kilau plus yang naik dari posisi Regara (digambar di `healFxG` pada `fxLayer`), serta menandai heal terakhir agar chip lifesteal di HUD berkilau selama 600 ms. Bila senjata punya `lifestealMaxPerSecond`, heal dibatasi laju isi-ulangnya oleh `lifestealHealCapped`: maksimal `maxPerSecond` HP per detik, dengan simpanan awal sebesar `maxPerSecond` (state disimpan di `WorldScene` dan direset saat pindah area). Pedang Penjaga memakai `lifesteal: 0.2` dan `lifestealMaxPerSecond: 4`; tanpa batas, 3 serangan per detik terhadap bos memulihkan sekitar 12,5 HP/detik, melebihi tekanan damage bos sekitar 7 HP/detik. Pickup equipment (mis. drop boss) dipungut tanpa memakai slot tas, otomatis dipakai, dan id-nya dicatat di `world.takenPickups` agar tetap dimiliki setelah berganti senjata. Boss Penjaga Reruntuhan memakai 5 aksi di `attacks.json` (forward, ring, targeted) dan menjatuhkan `equip_warden_blade` lewat `equipmentDrops`. Kelima serangan boss membawa `statusOnHit: { id: "paralyze" }` (serangan berat peluang 100%, serangan cepat 50%).

### 12.3 Makanan dan Memasak

- Musuh iblis menjatuhkan **daging aneh** (`item_strange_meat`), bahan makanan.
- **Daging matang** (`item_strange_meat_cooked`) memulihkan HP.
- **Daging mentah** bisa dimakan tetapi memberi status `poison`.
- Tidak ada sistem lapar. Makanan hanya untuk pemulihan.
- Memasak hanya bisa di **api unggun**, dan api unggun hanya bisa dibuat di **tempat aman (gua)**.

Definisi di data:

```json
// items.json (potongan)
[
  {
    "id": "item_strange_meat",
    "name": "Daging Aneh",
    "type": "ingredient",
    "stackMax": 12,
    "description": "Daging iblis. Mentah dan mencurigakan.",
    "icon": "meat_raw",
    "use": [{ "type": "status", "id": "poison" }]
  },
  {
    "id": "item_strange_meat_cooked",
    "name": "Daging Aneh Bakar",
    "type": "food",
    "stackMax": 12,
    "description": "Sudah layak makan.",
    "icon": "meat_cooked",
    "use": [{ "type": "heal", "amount": 30 }]
  }
]
```

```json
// recipes.json
[
  {
    "id": "recipe_grill_strange_meat",
    "station": "campfire",
    "input":  { "itemId": "item_strange_meat", "qty": 1 },
    "output": { "itemId": "item_strange_meat_cooked", "qty": 1 },
    "timeMs": 2000
  }
]
```

Aturan teknis api unggun:

- Area punya properti `safe` di `areas.json`. Hanya area `safe` yang punya objek `campfire_spot`.
- Interaksi pertama pada `campfire_spot` menyalakan api dan menyetel flag `campfire_lit:<areaId>`. Setelah menyala, interaksi membuka menu: **Masak**, **Istirahat**, **Simpan**.
- Karena api unggun hanya di gua, pemain membawa daging mentah di tas (maksimal 3 slot x 12) sampai ke gua. Selama belum ke gua, daging mentah adalah satu-satunya makanan darurat dengan risiko racun.

### 12.4 Catatan dan Jurnal

- 4 entri di `notes.json`, lokasi sesuai PRD: 1 di gua, sisanya di area dunia iblis dan dungeon kecil.
- Entri **baru bisa dikumpulkan setelah gua ditemukan**: event `area:entered` untuk `cave` dengan `first: true` menyetel flag `cave_found`. Entri punya `requires: ["cave_found"]`.
- Selama syarat belum terpenuhi, objek `note` di peta tidak bisa diinteraksi.
- Catatan di gua adalah pemicu: saat dikumpulkan, jurnal terbuka dan menampilkan jumlah entri yang belum ditemukan.
- Teks catatan (judul dan isi) dibungkus manual dan dipaginasi oleh modul murni `src/ui/noteLayout.ts` (`wrapNoteText`, `paginateLines`) dengan pengukuran lebar lewat `measureTextWidth` di `src/ui/primitives.ts`, sehingga isi tidak pernah melewati area panel atau menabrak footer; `↑↓` berpindah halaman di mode jurnal.
- Teks lengkap ditulis di fase konten. Struktur data hanya menyimpan id dan teks (bisa kosong sementara).

## 13. Struktur Data (Pengganti Database)

MVP **tidak memakai database dan tidak punya backend**. Semua data terbagi dua:

| Jenis | Lokasi | Sifat | Siapa yang mengubah |
|---|---|---|---|
| **Data konten** | `src/data/*.json` (di-bundle) dan `public/assets/maps/*.tmj` | Baca saja saat runtime | Pengembang, saat build |
| **Data progres (save)** | IndexedDB / localStorage pemain | Baca tulis | Game, saat bermain |

Data konten divalidasi saat boot dengan Zod. Jika ada ketidaksesuaian, game gagal dengan pesan yang jelas (mode dev) sehingga kesalahan data tidak lolos ke pemain.

### 13.1 Konvensi

- ID memakai `snake_case` dengan awalan: `item_`, `equip_`, `enemy_`, `attack_`, `quest_`, `note_`, `dlg_`, `recipe_`, `area_`.
- Hubungan antar data memakai ID, bukan salinan. Contoh: `enemy.drops[].itemId` merujuk ke `items.json`.
- Pemeriksaan **integritas referensi** saat boot: semua ID yang dirujuk harus ada.

### 13.2 Skema Konten (TypeScript)

```ts
// src/content/schema.ts (bentuk tipe; skema Zod mengikutinya)

export interface ItemDef {
  id: string; name: string; description: string;
  type: 'ingredient' | 'food' | 'quest';
  stackMax: number;                        // 1 = tidak bisa ditumpuk
  icon: string;                            // nama frame di atlas ui
  use?: UseEffect[];
}
export type UseEffect =
  | { type: 'heal'; amount: number }
  | { type: 'status'; id: string };

export interface EquipmentDef {
  id: string; name: string; description: string;
  slot: 'weapon' | 'armor';
  atk?: number; def?: number;
  lifesteal?: number;                      // fraksi damage yang menjadi HP (0..1)
  lifestealMaxPerSecond?: number;          // batas laju heal HP/detik (opsional)
  attackSfx?: string;                      // SFX tebasan khusus (default sfx_attack)
  slashColor?: string;                     // warna efek tebasan (#rrggbb)
  attackId?: string;                       // khusus senjata: serangan yang dipakai
  icon: string;
}

export interface EnemyDef {
  id: string; name: string;
  hp: number; atk: number; def: number;
  speed: number;                           // px per detik
  aggroRadius: number; attackRange: number;
  attacks: string[];                       // id AttackDef
  drops: { itemId: string; chance: number; qty: [number, number] }[];
  equipmentDrops?: { equipmentId: string; chance: number }[];
  xp: number;
  sprite: string;
}

export interface AreaDef {
  id: string; name: string;
  map: string;                             // path .tmj
  bundle: string;                          // nama bundle aset
  safe: boolean;
  music?: string;
}

export interface QuestDef {
  id: string; title: string; description: string;
  giver?: string;                          // id dialog/NPC bila ada
  objectives: Objective[];
  rewards: { xp?: number; items?: { itemId: string; qty: number }[] };
}
export type Objective =
  | { type: 'kill';  enemyId: string; count: number }
  | { type: 'reach'; areaId: string }
  | { type: 'talk';  dialogId: string }
  | { type: 'collect_note'; noteId: string };

export interface NoteDef {
  id: string; title: string;
  requires: string[];                      // flag yang harus aktif
  areaId: string;
  theme: string;                           // catatan desain
  text: string;                            // diisi di fase konten
}

export interface DialogDef {
  id: string;
  nodes: {
    id: string; speaker?: string; lines: string[];
    choices?: { text: string; next: string; if?: string[] }[];
    next?: string;
    effects?: { type: 'setFlag'; flag: string }[];
  }[];
  start: string;
}

export interface RecipeDef {
  id: string; station: 'campfire';
  input: { itemId: string; qty: number };
  output: { itemId: string; qty: number };
  timeMs: number;
}
```

### 13.3 Contoh Data

**`areas.json`**

```json
[
  { "id": "guild",   "name": "Guild Petualang", "map": "assets/maps/guild.tmj",   "bundle": "area:guild",   "safe": false },
  { "id": "forest",  "name": "Hutan",           "map": "assets/maps/forest.tmj",  "bundle": "area:forest",  "safe": false },
  { "id": "demon_1", "name": "Dunia Iblis I",   "map": "assets/maps/demon_1.tmj", "bundle": "area:demon_1", "safe": false },
  { "id": "demon_2", "name": "Dunia Iblis II",  "map": "assets/maps/demon_2.tmj", "bundle": "area:demon_2", "safe": false },
  { "id": "cave",    "name": "Gua",             "map": "assets/maps/cave.tmj",    "bundle": "area:cave",    "safe": true }
]
```

**`enemies.json` (potongan)**

```json
[
  {
    "id": "enemy_slime",
    "name": "Slime",
    "hp": 14, "atk": 3, "def": 0, "speed": 40,
    "aggroRadius": 80, "attackRange": 18,
    "attacks": ["attack_slime_bump"],
    "drops": [],
    "xp": 5,
    "sprite": "slime"
  },
  {
    "id": "enemy_demon_grunt",
    "name": "Iblis Rendahan",
    "hp": 47, "atk": 5, "def": 1, "speed": 55,
    "aggroRadius": 100, "attackRange": 22,
    "attacks": ["attack_demon_slash"],
    "drops": [{ "itemId": "item_strange_meat", "chance": 0.6, "qty": [1, 2] }],
    "xp": 12,
    "sprite": "demon_grunt"
  }
]
```

**`attacks.json` (potongan)**

```json
[
  {
    "id": "attack_demon_slash",
    "windupMs": 450, "activeMs": 120, "recoveryMs": 400,
    "power": 2, "knockbackPx": 24,
    "hitbox": { "w": 28, "h": 20, "reach": 16 },
    "telegraph": "flash"
  }
]
```

**`quests.json` (potongan)**

```json
[
  {
    "id": "quest_first_hunt",
    "title": "Berburu Slime",
    "description": "Ambil misi pertama dari guild dan kalahkan slime di hutan.",
    "objectives": [{ "type": "kill", "enemyId": "enemy_slime", "count": 3 }],
    "rewards": { "xp": 20 }
  },
  {
    "id": "quest_find_safe_place",
    "title": "Tempat Berlindung",
    "description": "Bertahan hidup dan temukan tempat yang aman.",
    "objectives": [{ "type": "reach", "areaId": "cave" }],
    "rewards": {}
  }
]
```

Jumlah slime pada contoh adalah placeholder, bukan angka dari PRD. HP musuh iblis (Iblis Rendahan, Iblis Kasar, Penjaga Reruntuhan) dinaikkan 80% dari nilai awal; HP boss kemudian disetel ke 510 (270 → 510) sebagai penyetelan kesulitan; nilai aktual ada di `src/data/enemies.json`.

**`notes.json`**

```json
[
  { "id": "note_cave_01",   "title": "Catatan 1", "areaId": "cave",    "requires": ["cave_found"],
    "theme": "Iblis menjauhi gua ini karena hawa atau segel tua", "text": "" },
  { "id": "note_demon1_02", "title": "Catatan 2", "areaId": "demon_1", "requires": ["cave_found"],
    "theme": "Celah teleportasi muncul tak terduga; ada jalan pulang", "text": "" },
  { "id": "note_demon2_03", "title": "Catatan 3", "areaId": "demon_2", "requires": ["cave_found"],
    "theme": "Kebiasaan monster dan dagingnya: mentah meracuni, dibakar jinak", "text": "" },
  { "id": "note_dungeon_04","title": "Catatan 4", "areaId": "demon_2", "requires": ["cave_found"],
    "theme": "Jurnal terputus, menunggu perintah dari atas", "text": "" }
]
```

### 13.4 Validasi dan Pemuatan

```ts
// src/content/ContentRepository.ts (alur)
// 1. import JSON -> 2. parse dengan skema Zod -> 3. cek integritas referensi -> 4. bekukan (Object.freeze)
export class ContentRepository {
  item(id: string): ItemDef { /* throw jika tidak ada */ }
  equipment(id: string): EquipmentDef { /* ... */ }
  enemy(id: string): EnemyDef { /* ... */ }
  attack(id: string): AttackDef { /* ... */ }
  area(id: string): AreaDef { /* ... */ }
  quest(id: string): QuestDef { /* ... */ }
  note(id: string): NoteDef { /* ... */ }
  recipe(id: string): RecipeDef { /* ... */ }
  status(id: string): StatusEffectDef { /* ... */ }
  readonly combat: CombatConfig;
}
```

## 14. Save dan Load

### 14.1 Skema Save (Data Progres)

Save adalah **JSON murni** (tanpa fungsi, `Map`, atau `Set`; gunakan array dan objek biasa), berversi, dan bisa diekspor/diimpor.

```ts
// src/save/schema.ts
export const CURRENT_SAVE_VERSION = 3;

export interface SaveData {
  version: number;
  meta: { savedAt: string; playTimeSec: number; build: string };
  player: {
    areaId: string; x: number; y: number;
    hp: number; stamina: number; level: number; xp: number;
  };
  equipment: { weapon: string | null; armor: string | null };
  bag: ({ itemId: string; qty: number } | null)[];   // panjang 3
  dimensionalStorage: ({ itemId: string; qty: number } | null)[]; // Kantong Dimensi, panjang 12, qty maks 72
  flags: Record<string, boolean | number | string>;  // mis. cave_found
  quests: Record<string, { state: 'active' | 'done'; progress: number[] }>;
  journal: { collected: string[] };                  // id catatan
  world: {
    openedChests: string[];
    defeatedBosses: string[];
    takenPickups: string[];                          // pickup sekali ambil
    litCampfires: string[];                          // areaId
  };
  time: { day: number; minute: number };
  skills: { counts: Record<string, number>; equipped: string | null };
}
```

Contoh:

```json
{
  "version": 3,
  "meta": { "savedAt": "2026-12-08T10:00:00.000Z", "playTimeSec": 1320, "build": "0.1.0" },
  "player": { "areaId": "cave", "x": 160, "y": 96, "hp": 70, "stamina": 100, "level": 3, "xp": 40 },
  "equipment": { "weapon": "equip_iron_sword", "armor": null },
  "bag": [{ "itemId": "item_strange_meat", "qty": 5 }, { "itemId": "item_strange_meat_cooked", "qty": 2 }, null],
  "dimensionalStorage": [null, null, null, null, null, null, null, null, null, null, null, null],
  "flags": { "cave_found": true },
  "quests": { "quest_find_safe_place": { "state": "done", "progress": [1] } },
  "journal": { "collected": ["note_cave_01"] },
  "world": { "openedChests": [], "defeatedBosses": [], "takenPickups": [], "litCampfires": ["cave"] },
  "time": { "day": 1, "minute": 780 },
  "skills": { "counts": {}, "equipped": null }
}
```

**Tidak disimpan:** cooldown (dash dan dodge sempurna), status aktif, serangan yang sedang berjalan, dan state AI musuh. Saat dimuat, semuanya direset. Musuh non-boss muncul ulang saat area dimasuki. Skill aktif memakai bagian `skills` (counts dan equipped) di save.

### 14.2 `SaveRepository`

Satu antarmuka, sehingga penyimpanan lokal bisa diganti penyimpanan jarak jauh di rilis berikutnya tanpa mengubah kode game.

```ts
// src/save/SaveRepository.ts
export interface SaveSummary { slot: number; savedAt: string; areaId: string; level: number; playTimeSec: number }

export interface SaveRepository {
  list(): Promise<SaveSummary[]>;
  read(slot: number): Promise<SaveData | null>;
  write(slot: number, data: SaveData): Promise<void>;
  delete(slot: number): Promise<void>;
  exportJson(slot: number): Promise<string>;
  importJson(slot: number, json: string): Promise<SaveData>; // validasi Zod
}
```

- Implementasi MVP: `LocalSaveRepository` memakai `idb-keyval` (kunci `atp:save:<slot>`), dengan cadangan `localStorage` bila IndexedDB gagal.
- Jumlah slot: 3 (sesuai PRD).
- Pengaturan (volume, remap tombol) disimpan terpisah di kunci `atp:settings` — detail di bawah.

#### Implementasi aktual (M7)

Repo lokal memakai `KeyValueStore` (`src/save/KeyValueStore.ts`) berbilihan:
IndexedDB lebih dulu, `localStorage` bila API tidak ada atau menulis ditolak
(mode privat), dan map di memori sebagai usaha terakhir supaya permainan tetap
berjalan walau penyimpanan mati — jenis storage yang menang dicatat, jadi
fallback terlihat, bukan diam-diam.

Aturan yang mengikat (dan diuji):

- **Baca tidak pernah memperbaiki.** Payload yang tidak valid melempar
  `SaveValidationError` yang menyebut path-nya (`bag.0.qty`), versi yang lebih
  baru melempar `SaveVersionError`, dan daftar ringkasan memperlakukan slot
  yang tidak terbaca sebagai slot kosong.
- **Tulis memvalidasi lebih dulu**, jadi payload rusak tidak pernah jadi save,
  dan impor memvalidasi sebelum menyentuh slot — slot lama tetap utuh bila
  berkas impor tidak valid.
- **Migrasi** adalah tabel hop per versi (`src/save/migrations.ts`): v1→v2
  menambah `skills` default, v2→v3 menambah `dimensionalStorage` kosong.
  Rantai yang sama dipakai read dan impor.
- **Autosave** (`src/save/AutosaveService.ts`) berjalan saat ganti area dan
  istirahat di api unggun, menulis ke slot yang terakhir dipakai pemain dan
  menggabungkan burst trigger menjadi satu write lanjutan. Event hasil simpan
  (`save:written`/`save:deleted`/`save:failed`/`save:loaded`) adalah sumber
  kebenaran tunggal untuk UI.

Catatan validasi lengkap: `docs/implement/M7-validation.md`.

#### Pengaturan pemain (`atp:settings`, M6)

#### Pengaturan pemain (`atp:settings`, M6)

`src/save/SettingsStore.ts` (M6, berjalan sebelum save/load M7):

```ts
// bentuk umum
export interface Settings {
  version: 1;
  musicVolume: number;      // 0–100, di-clamp saat dibaca/ditulis
  sfxVolume: number;
  reduceScreenShake: boolean;
  bindings: Readonly<Record<InputAction, readonly string[]>>;
}
```

Aturan kontrak:

- Kunci `atp:settings` **tidak** berada di namespace `atp:save:<slot>`, sehingga menghapus save tidak menghapus preferensi pemain.
- Setiap pembacaan disanitasi: nilai di-clamp, kode tombol dinormalkan, dan binding yang bentrok dengan aksi lain **mengembalikan seluruh binding ke default** (lebih aman daripada membiarkan dua aksi berbagi satu tombol).
- Storage yang korup atau tidak bisa dibaca hanya jatuh ke default; boot tidak gagal karena pengaturan rusak.
- `InputManager` dibangun dari binding tersimpan sebelum frame pertama, sehingga remap langsung berlaku tanpa restart.
- Di perangkat sentuh, `SettingsView` menyembunyikan baris remap dan menampilkan petunjuk sentuh; data `bindings` tetap disimpan dan dipakai.
- Audio manager memakai volume tersimpan; playback tetap menunggu gesture pengguna pertama (kebijakan autoplay browser).

### 14.3 Migrasi

```ts
// src/save/migrations.ts
export const migrations: Record<number, (old: any) => any> = {
  // 1 -> 2: contoh bentuk
  // 1: (s) => ({ ...s, version: 2, journal: s.journal ?? { collected: [] } }),
};

export function migrate(raw: any): SaveData {
  let v = raw.version ?? 0;
  while (v < CURRENT_SAVE_VERSION) {
    raw = migrations[v]!(raw);
    v = raw.version;
  }
  return raw;
}
```

Aturan: save dari versi lebih baru ditolak. Save yang gagal validasi **tidak menimpa** data lama dan menawarkan ekspor mentah.

### 14.4 Kapan Menyimpan

| Pemicu | Jenis |
|---|---|
| Ganti area | Otomatis (slot aktif) |
| Istirahat/Simpan di api unggun | Otomatis dan manual |
| Menu jeda, pilih Simpan | Manual |

## 15. Alur dan Flowchart

### 15.1 Boot dan Memulai Game

```mermaid
flowchart TD
  A["Halaman dimuat"] --> B["Buat Application PixiJS"]
  B --> C["BootScene: muat bundle boot dan core"]
  C --> D["Validasi JSON konten (Zod)"]
  D -->|gagal| E["Tampilkan pesan error"]
  D -->|lolos| F["Inisialisasi services"]
  F --> G["MenuScene"]
  G -->|Game baru| H["Buat SaveData awal"]
  G -->|Lanjutkan| I["Baca save, migrasi, validasi"]
  H --> J["WorldScene: area guild"]
  I --> K["WorldScene: area dari save"]
```

### 15.2 Satu Frame

```mermaid
flowchart LR
  T["ticker.deltaMS"] --> ACC["akumulator += delta, maks 250 ms"]
  ACC --> Q{"akumulator >= 16.67 ms?"}
  Q -->|ya| U["update logika 1 langkah"]
  U --> SUB["akumulator -= 16.67 ms"]
  SUB --> Q
  Q -->|tidak| R["render dengan alpha"]
```

### 15.3 Dash dan Dodge

```mermaid
flowchart TD
  P["Tekan dash"] --> C1{"Bisa bertindak, stamina cukup, cooldown dash selesai?"}
  C1 -->|tidak| X["Abaikan atau buffer maks 100 ms"]
  C1 -->|ya| W{"Ada serangan musuh yang akan mengenai dalam jendela dodge?"}
  W -->|tidak| D1["Dash biasa: beberapa langkah, tanpa kebal"]
  W -->|ya| CD{"Cooldown dodge sempurna selesai?"}
  CD -->|tidak| D1
  CD -->|ya| D2["Dodge sempurna: dash dan kebal singkat"]
  D2 --> S["Slow 80 persen selama 2 detik ke semua musuh yang sedang bertarung"]
  S --> CD2["Mulai cooldown 15 detik"]
```

### 15.4 Serang dan Parry

```mermaid
flowchart TD
  A["Tekan attack"] --> B{"Ada serangan musuh yang akan mengenai dalam jendela parry?"}
  B -->|ya| P["Parry: batalkan serangan itu, musuh knockback dan stagger"]
  B -->|tidak| N["Serangan biasa: windup, aktif, recovery"]
  N --> H{"Hitbox mengenai musuh?"}
  H -->|ya| DM["Hitung damage, knockback, status"]
  H -->|tidak| E["Selesai"]
```

### 15.5 Pindah Area

```mermaid
flowchart TD
  D["Pemain menyentuh door"] --> F["Fade out dan bekukan input"]
  F --> U["Bongkar area lama: view dan bundle aset"]
  U --> L["Muat bundle area baru dan parse .tmj"]
  L --> S["Bangun entity: musuh, pickup, catatan, api unggun"]
  S --> P["Taruh pemain di spawn tujuan"]
  P --> EV["Emit area:entered"]
  EV --> FI["Fade in dan aktifkan input"]
```

### 15.6 Memungut Item

```mermaid
flowchart TD
  P["Pemain memungut pickup"] --> T{"Jenis item"}
  T -->|equipment| EQ["Pasang ke slot equipment"]
  T -->|item tas| A["Bag.add"]
  A --> R{"Jumlah tersimpan lebih dari 0?"}
  R -->|ya| OK["Kurangi jumlah pickup, hapus bila habis, emit item:picked"]
  R -->|tidak| FL["Tidak terjadi apa-apa, item tetap di dunia, emit item:pickupFailed"]
```

### 15.7 Api Unggun dan Memasak

```mermaid
flowchart TD
  A["Interact di campfire_spot"] --> S{"Area safe?"}
  S -->|tidak| N["Tidak bisa dinyalakan"]
  S -->|ya| L{"Api sudah menyala?"}
  L -->|tidak| LI["Nyalakan api, set flag campfire_lit"]
  L -->|ya| M["Menu api unggun"]
  LI --> M
  M --> C["Masak: daging mentah di tas menjadi daging matang"]
  M --> R["Istirahat: pulihkan HP dan stamina"]
  M --> SV["Simpan ke slot"]
```

### 15.8 Simpan dan Muat

```mermaid
flowchart TD
  W["Simpan: kumpulkan state dari domain"] --> V1["Validasi Zod"]
  V1 --> WR["Tulis ke IndexedDB, cadangan localStorage"]

  LD["Muat: baca JSON"] --> VER{"Versi save"}
  VER -->|lebih lama| MIG["Jalankan migrasi berurutan"]
  VER -->|sama| VAL["Validasi Zod"]
  VER -->|lebih baru| ERR["Tolak: save dari versi lebih baru"]
  MIG --> VAL
  VAL -->|gagal| ERR2["Tolak, jangan timpa, tawarkan ekspor mentah"]
  VAL -->|lolos| AP["Terapkan ke state dan bangun WorldScene"]
```

### 15.9 Catatan dan Jurnal

```mermaid
flowchart TD
  A["Pemain pertama kali masuk area cave"] --> B["area:entered first=true"]
  B --> C["Set flag cave_found"]
  C --> D["Semua note requires cave_found menjadi bisa dipungut"]
  D --> E["Pemain memungut catatan"]
  E --> F["Tambah ke journal.collected, emit note:collected"]
```

## 16. Pengujian

Unit test (Vitest) hanya untuk logika murni, tanpa PixiJS dan tanpa browser. Waktu diatur lewat `simTimeMs` buatan agar tes deterministik. Adapter sentuh diuji dengan DOM tiruan minimal (`tests/helpers/fakeDom.ts`), tanpa jsdom atau PixiJS.

| Modul | Yang diuji |
|---|---|
| `ThreatEvaluator` | Tepi jendela: tepat di batas, terlalu dini, terlalu lambat, hitbox tidak mengenai |
| Dash/dodge | Dodge sempurna aktif; cooldown 15 detik; selama cooldown tombol jadi dash biasa meski syarat terpenuhi |
| `StatusEffects` | Slow tidak ditumpuk, durasi 2 detik, poison tick dan refresh, paralyze membekukan gerak dan aksi |
| `BossAndMap` | HP boss 510, power serangan boss x2,2 (+120%), semua aksi boss bawa efek lumpuh, enrage di bawah 30% HP (urutan acak, 3x, jeda 250 ms), gerbang arena, boss dorman sebelum arena dibuka, suara tebasan per pedang |
| `engagedEnemies` | Hanya musuh dengan target pemain dan state yang tepat, bukan satu peta |
| `Parry` | Serangan dibatalkan, musuh knockback dan stagger |
| `DamageCalc` | `max(1, atk - def)`, variasi dalam batas |
| `Bag` | 3 slot, tumpukan 12, tas penuh mengembalikan 0, sisa pickup benar |
| `Equipment` | Slot terpisah, tidak memakai slot tas |
| Resep memasak | Daging mentah menjadi matang, hanya di area safe dengan api menyala |
| `ContentRepository` | Skema valid, referensi hilang terdeteksi |
| Save | Validasi, migrasi berurutan, save versi lebih baru ditolak, ekspor/impor |
| `applySave` + `resetTransient` | Vitals/progression/posisi/bag/equipment/flags/journal/quest/jam dipulihkan; cooldown, status, serangan berjalan, dan buffered press direset saat load |
| `AutosaveService` | Autosave saat ganti area dan istirahat api unggun, slot aktif mengikuti simpan/muat manual, burst trigger digabung |
| `hudModel` | Label HP/stamina (`KRITIS`/`KURANG`/`HABIS`), format jam & fase, status indikator dodge, indikator pasif lifesteal, model slot tas, peringatan boss, prompt interaksi |
| `screenShakeOffset` | Nol sebelum/sesudah jendela shake, deterministik terhadap waktu simulasi, kemerosotan, dan faktor mode kurangi |
| `SettingsStore` | Kunci `atp:settings` terpisah dari save, clamp volume, tolak remap bentrok, jatuh ke default bila storage korup/bentrok, reset |
| `AudioManager` | Satu track per area, tanpa `AudioContext` sebelum gesture, track yang diinginkan mulai saat unlock, aman bila audio tidak tersedia |
| `KeyboardInputAdapter` | Capture tombol mentah untuk remap tanpa memicu aksi game |
| `TouchInputAdapter` | Deadzone dan 8 arah joystick; tampil hanya saat pointer utama kasar (mobile) dan tetap tersembunyi di desktop walau ada layar sentuh (`maxTouchPoints`/`ontouchstart` tidak lagi memicunya); pemetaan delapan tombol (termasuk item cepat slot 1–3) ke `injectPress`/`release`; jumlah item di tombol cepat dan kelas `is-empty` saat slot kosong, termasuk integrasi dengan `Bag` saat pickup dan item habis; multi-sentuh joystick + tombol; tombol sama dengan dua jari; reset saat blur, halaman tersembunyi, `pointercancel`, dan `destroy`; alur menu dan alur dunia lewat `InputManager`, termasuk item cepat sambil bergerak |

Contoh:

```ts
// tests/ThreatEvaluator.test.ts
import { describe, it, expect } from 'vitest';
import { queryThreats } from '@/combat/ThreatEvaluator';

describe('queryThreats', () => {
  const hurtbox = { x: 0, y: 0, w: 10, h: 10 };
  const attack = (hitAtMs: number) => ({
    id: 1, ownerId: 2, ownerTeam: 'demon' as const, defId: 'a',
    phase: 'windup' as const, startedAtMs: 0, hitAtMs,
    hitbox: { x: 0, y: 0, w: 10, h: 10 }, alreadyHit: new Set<number>(),
  });

  it('mendeteksi serangan di dalam jendela', () => {
    expect(queryThreats([attack(1000)], hurtbox, 'player', 900, 160)).toHaveLength(1);
  });
  it('mengabaikan tekan terlalu dini', () => {
    expect(queryThreats([attack(1000)], hurtbox, 'player', 700, 160)).toHaveLength(0);
  });
  it('mengabaikan tekan setelah serangan mengenai', () => {
    expect(queryThreats([attack(1000)], hurtbox, 'player', 1001, 160)).toHaveLength(0);
  });
});
```

Pengujian manual (playtest): rasa jendela dodge dan parry, kejelasan telegraf serangan, performa 60 FPS di laptop menengah, dan alur lengkap dari guild sampai gua.

## 17. Build dan Rilis ke itch.io

### 17.1 Build

```bash
bun install
bun run typecheck
bun run test
bun run build      # hasil di dist/
```

- `base: './'` di `vite.config.ts` membuat semua path relatif, wajib untuk itch.io.
- Muat aset runtime dengan `import.meta.env.BASE_URL` sebagai awalan, jangan memakai path absolut `/assets/...`.

### 17.2 Paket untuk itch.io

1. Kompres **isi** folder `dist/` menjadi satu ZIP, dengan `index.html` di **akar** ZIP (bukan di dalam subfolder).
2. Unggah di halaman proyek itch.io, pilih jenis **HTML** (dimainkan di browser).
3. Atur ukuran embed (saran awal 960x540, kelipatan bulat dari 480x270) dan aktifkan tombol fullscreen.
4. Periksa batas ukuran dan jumlah file pada dokumentasi itch.io sebelum rilis.

### 17.3 Daftar Periksa Sebelum Rilis

- Game berjalan dari ZIP di embed itch.io, bukan hanya dari `bun run dev`.
- **Penyimpanan di embed:** uji save dan load di dalam iframe itch.io, termasuk jendela privat. Browser tertentu membatasi penyimpanan pihak ketiga. Cadangan `localStorage` dan ekspor/impor save harus berfungsi.
- Audio mulai setelah interaksi pertama (klik di menu).
- Tidak ada aset berlisensi yang belum tercatat di `CREDITS.md`.
- Tidak ada panggilan jaringan selain memuat berkas game sendiri.

## 18. Pemetaan ke Roadmap PRD

| Fase PRD | Modul yang dibangun |
|---|---|
| 0. Setup dan prototipe | Proyek bun + Vite + PixiJS, `GameLoop`, `Scene` dan `SceneManager` minimal, `InputManager`, `TiledMap`, collision tile, `Camera` |
| 1. Fondasi dunia | `AreaManager`, `TileLayerView`, transisi area, `AssetLoader` (bundle per area), loader `.tmj` lengkap |
| 2. Interaksi | `World` ECS, `InteractionSystem`, `DialogScene`, `TriggerZone`, pickup, `Bag` dasar |
| 3. Combat | `AttackInstance`, `ThreatEvaluator`, `DamageCalc`, `EnemyAISystem`, `StatusEffects`, dash/dodge dan parry, `combat.json` |
| 4. Progres | `PlayerState` (level, stat), `Equipment`, perilaku tas penuh, makanan, api unggun dan memasak |
| 5. Quest | `QuestSystem`, `QuestLog`, `Journal` dan catatan |
| 6. Waktu, save, UI | `GameClock` dan overlay siang-malam, `SaveRepository`, migrasi, menu, pengaturan |
| 7. Konten dan boss | Konten 5 area, boss mini, musik dan SFX, penyeimbangan angka |
| 8. Poles dan rilis | Optimasi, perbaikan bug, build dan unggah ke itch.io |

## 19. Asumsi yang Perlu Dikonfirmasi

Hal berikut belum diputuskan di PRD dan diisi dengan asumsi di dokumen ini. Semuanya mudah diubah karena berbasis data atau terisolasi di satu modul.

| # | Asumsi | Dampak jika berubah |
|---|---|---|
| 1 | Resolusi internal 480x270, tile 16x16 | Ukuran peta, UI, dan sprite |
| 2 | Biaya stamina dash 20, cooldown dash 400 ms, durasi dash 120 ms | Hanya `combat.json` |
| 3 | Jendela dodge sempurna 160 ms, kebal 350 ms | Hanya `combat.json` |
| 4 | Jendela parry 120 ms (PRD: 100-150 ms), stagger musuh 600 ms | Hanya `combat.json` |
| 5 | Dodge sempurna memakai biaya stamina yang sama dengan dash | `PlayerControlSystem` |
| 6 | Api unggun tidak butuh bahan untuk dinyalakan | `InteractionSystem`, data resep |
| 7 | Istirahat di api unggun memulihkan HP dan stamina penuh | `InteractionSystem` |
| 8 | Memungut equipment memasangnya otomatis ke slot | `InteractionSystem`, UI |
| 9 | Racun tidak membunuh (HP minimal 1) | `StatusEffectSystem` |
| 10 | Angka penyembuhan daging matang 30, racun 2 per detik selama 8 detik | `items.json`, `status-effects.json` |
| 11 | Setelah pemain mati: muat save terakhir | `WorldScene`, `GameOverScene` |
| 12 | Musuh non-boss muncul ulang saat area dimasuki | `AreaManager` |
| 13 | Pickup bisa dipungut dengan menekan `interact` atau menyentuhnya (per jenis pickup) | `InteractionSystem` |

## 20. Di Luar Lingkup Dokumen Ini

Dibahas di dokumen terpisah dan tidak termasuk MVP:

- Backend, akun (login email + kata sandi), dan cloud save di VPS, termasuk struktur database untuk itu.
- Penyempurnaan UI mobile lanjutan (mis. kustomisasi tata letak tombol sentuh).
- Antagonis utama, iblis bersahabat, dan cerita game penuh.

Titik sambung yang sudah disiapkan agar penambahan nanti tidak merombak kode:

- `SaveRepository` adalah antarmuka, sehingga `RemoteSaveRepository` bisa menggantikan `LocalSaveRepository` lewat `Services`.
- `InputManager` memetakan perangkat ke **aksi**; `TouchInputAdapter` sudah menjadi sumber input sentuh untuk aksi yang sama, sehingga penyempurnaan kontrol sentuh lanjutan tidak perlu merombak skema aksi.
- `SaveData` berversi dan JSON murni, sehingga bisa dikirim apa adanya ke server.
