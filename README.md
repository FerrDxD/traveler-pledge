# A Traveler Pledge

Fondasi MVP game RPG action-adventure pixel art 2D top-down berbasis browser.

## Persyaratan

- Bun **1.4.5** (package manager dan task runner)
- Node.js **v24.22.1** (runtime untuk Vite)

Versi di atas adalah versi yang dipakai saat fondasi proyek ini diverifikasi.

## Mulai

```sh
bun install
bun run dev
```

Buka alamat lokal yang dicetak Vite di terminal.

## Perintah

| Perintah               | Fungsi                                               |
| ---------------------- | ---------------------------------------------------- |
| `bun run dev`          | Menjalankan server pengembangan Vite                 |
| `bun run typecheck`    | Memeriksa tipe TypeScript                            |
| `bun run test`         | Menjalankan tes Vitest                               |
| `bun run lint`         | Menjalankan ESLint                                   |
| `bun run format`       | Memformat berkas dengan Prettier                     |
| `bun run format:check` | Memeriksa format tanpa mengubah berkas               |
| `bun run build`        | Memeriksa tipe dan membuat build produksi di `dist/` |
| `bun run preview`      | Menjalankan pratinjau build produksi                 |

## Fondasi saat ini

- Bootstrap PixiJS menggunakan resolusi internal 480×270. Canvas mempertahankan rasio 16:9, menggunakan skala integer bila viewport cukup besar, dan diperkecil proporsional pada viewport yang lebih kecil. Area sisa menjadi letterbox.
- Pixel rounding aktif, antialiasing nonaktif, dan tekstur menggunakan nearest-neighbor.
- Aplikasi dibangun dengan path relatif untuk mendukung embed HTML5.

Gameplay, peta, dan aset final belum diimplementasikan. Lihat [`docs/MILESTONES.md`](docs/MILESTONES.md) untuk urutan kerja.

## Navigasi scaffold M1

Kerangka scene M1 dapat dijalankan dengan `bun run dev`:

- **E**: mulai dari menu; membuka/menutup dialog saat di dunia.
- **Escape**: membuka jeda dan melanjutkan permainan.
- **I**: kembali ke menu dari dunia.

Scene dunia, dialog, dan jeda masih berupa placeholder; gameplay belum termasuk M1.
