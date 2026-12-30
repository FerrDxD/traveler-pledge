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
| `bun run test` | Vitest untuk logika murni dan adapter sentuh (15 berkas, 166 tes) |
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
| Tas | B |
| Perlengkapan | I |
| Jeda | Esc |

Di desktop, semua tombol yang dapat dipetakan bisa diubah lewat **Jeda → Pengaturan → Petakan Ulang Tombol**
(atau **Menu Utama → Pengaturan**). Pengaturan lain: volume musik/SFX dan pengurangan guncangan layar.

### Kontrol sentuh (mobile)

Di perangkat mobile (hp/tablet), overlay kontrol virtual tampil otomatis di atas kanvas. Di desktop
overlay **selalu disembunyikan**, termasuk pada desktop dengan layar sentuh (keyboard+mouse dipakai):

| Kontrol | Fungsi |
| --- | --- |
| Joystick kiri-bawah | Gerak 8 arah; di menu dan dialog memilih baris atau jawaban |
| Serang | Serangan (tekan tepat saat musuh menyerang = parry) |
| Dash | Dash (tekan tepat saat serangan hampir kena = perfect dodge) |
| Interaksi | Konfirmasi menu, lanjut dialog, dan interaksi di dunia |
| Item 1 / Item 2 / Item 3 | Pakai item tas slot 1–3 (di atas tombol aksi, kanan-bawah); jumlah item tampil di tombol, dan tombol diredupkan saat slot kosong |
| Tas | Buka/tutup tas, termasuk dari panel jeda |
| Jeda | Buka/tutup panel jeda atau kembali dari submenu |

- Semua tombol bisa dipakai bersamaan (multi-sentuh), misalnya joystick + Dash.
- Di perangkat sentuh, baris **Petakan Ulang Tombol** disembunyikan karena remap membutuhkan tombol keyboard.
- Orientasi lanskap disarankan; overlay tetap muat di potret.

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
  input/      binding, buffer input, capture tombol, adapter sentuh
  save/       repositori simpanan, migrasi, pengaturan
  scenes/     Boot, Menu, Dialog, Ui (overlay), World
  ui/         HUD, panel, pengaturan, primitif, model HUD murni
  world/      peta Tiled, kamera, tampilan area
scripts/      generator aset & peta
tests/        tes Vitest
docs/implement/ catatan validasi M6 & M7
```

## Komunitas & Lisensi

- [Contributing](CONTRIBUTING.md) — cara ikut berkontribusi, konvensi commit/branch, dan aturan kerja
- [Code of Conduct](CODE_OF_CONDUCT.md) — Contributor Covenant v2.1
- [Security Policy](SECURITY.md) — cara melaporkan celah keamanan

Hak cipta © 2026 FerrDxD. Proyek ini dilisensikan di bawah
[GNU General Public License v3.0](LICENSE) — lihat [CREDITS.md](CREDITS.md)
untuk lisensi aset pihak ketiga.
