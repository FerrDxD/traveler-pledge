# A Traveler Pledge — Demo MVP (0.1.0)

RPG action-adventure piksel 2D top-down. Regara, seorang pengembara, harus menemukan
tempat aman di dunia iblis dan mengalahkan Penjaga Reruntuhan.

## Menjalankan

Prasyarat: [Bun](https://bun.sh) 1.3+ (diuji dengan Bun 1.3.14).

```bash
bun install
bun run dev      # http://localhost:3001
bun run build    # typecheck + bundel produksi ke dist/
bun run preview  # menyajikan dist/ di http://localhost:4173
```

Skrip lain:

| Perintah | Fungsi |
| --- | --- |
| `bun run typecheck` | `tsc --noEmit` (TypeScript strict) |
| `bun run test` | Vitest untuk logika murni (12 berkas, 97 tes) |
| `bun run assets` | Bangkitkan ulang sprite, tileset, audio, dan SFX ke `public/assets/` |
| `bun run maps` | Bangkitkan ulang peta `.tmj` ke `public/assets/maps/` |

## Kontrol bawaan

| Aksi | Tombol |
| --- | --- |
| Gerak | W A S D / panah |
| Serang (tekan tepat saat musuh menyerang = parry) | J / Z |
| Dash (tepat saat serangan hampir kena = perfect dodge, lambat 80% 2 dtk) | K / Spasi |
| Interaksi / lanjut dialog | E / Enter |
| Pakai item slot 1–3 | 1 / 2 / 3 |
| Tas | I / Tab |
| Jeda | Esc |

Semua tombol yang dapat dipetakan bisa diubah lewat **Jeda → Pengaturan → Petakan Ulang Tombol**
(atau **Menu Utama → Pengaturan**). Pengaturan lain: volume musik/SFX dan pengurangan guncangan layar.

## Alur permainan

1. **Guild** — bicara ke Master Guild untuk menerima quest pertama.
2. **Hutan Bacaan** — kalahkan 4 slime, lalu masuki portal di timur laut.
3. **Reruntuhan Iblis (demon_1 → demon_2)** — ambil Pedang Besi, cari Kunci Ruang Bawah,
   buka gerbang, kalahkan Penjaga Reruntuhan.
4. **Gua** — tempat aman: nyalakan api unggun untuk memasak Daging Aneh menjadi Daging Aneh Bakar
   (pulihkan 30 HP) dan beristirahat (autosave). Catatan dunia iblis baru muncul setelah gua ditemukan.

Simpanan: 3 slot berversi (JSON murni) di IndexedDB dengan fallback localStorage.
Autosave terjadi saat pindah area dan beristirahat. Ekspor/Impor JSON tersedia lewat tombol
di layar pilih slot. Lihat [CREDITS.md](CREDITS.md) untuk lisensi aset.

## Struktur

```
src/
  ai/         A* (utilitas)
  assets/     pemuat atlas sprite
  audio/      Howler.js (musik & SFX)
  combat/     damage, status, evaluasi dash/parry (murni)
  content/    skema Zod + repositori konten
  core/       Game, GameLoop, SceneManager, EventBus, GameClock
  data/       konten JSON: item, equipment, musuh, serangan, quest, catatan, dialog, area
  game/       FlagStore, Bag, Equipment, PlayerState, QuestLog, Journal
  input/      binding, buffer input, capture tombol
  save/       repositori simpanan, migrasi, pengaturan
  scenes/     Boot, Menu, Dialog, Ui (overlay), World
  ui/         HUD, panel, pengaturan, primitif, model HUD murni
  world/      peta Tiled, kamera, tampilan area
scripts/      generator aset & peta
tests/        tes Vitest
docs/implement/ catatan validasi M6 & M7
```
