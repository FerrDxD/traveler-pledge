# Rancangan Implementasi M0.1–M0.5

> Status: rancangan untuk ditinjau; belum diimplementasikan.
> Dasar: `docs/MILESTONES.md`, `docs/ARCHITECT.md`, dan `docs/DESIGN.md`.

## Tujuan

Siapkan fondasi proyek yang bisa dijalankan dan dibangun sebagai aplikasi web statis: TypeScript strict, Vite, Bun, Vitest, ESLint, Prettier, serta bootstrap PixiJS pada resolusi internal 480×270 dengan tampilan piksel tajam.

## Cakupan

- M0.1: setup TypeScript strict, Vite, Bun, dan lockfile.
- M0.2: skrip `dev`, `build`, `typecheck`, `test`, `lint`, dan `format`.
- M0.3: alias import, base path relatif untuk deployment itch.io, dan struktur folder awal.
- M0.4: bootstrap PixiJS dengan resolusi 480×270, nearest scaling, pixel rounding, antialias nonaktif, integer scaling, dan letterbox.
- M0.5: README berisi versi Bun yang digunakan dan cara menjalankan proyek.

Di luar cakupan: M0.6–M0.7 (pipeline ekspor aset dan prototipe Regara), core engine M1, peta/gameplay, serta pilihan final palet, font, atau aset. Tidak akan dibuat placeholder visual yang menyiratkan keputusan artistik final.

## Pendekatan

Gunakan scaffold Vite `vanilla-ts` sebagai dasar, lalu sesuaikan konfigurasinya dengan arsitektur proyek. Ini meminimalkan konfigurasi buatan sendiri, tetap menghasilkan build statis yang cocok untuk itch.io, dan memberi fondasi browser sederhana sebelum engine game dibangun. PixiJS hanya digunakan pada bootstrap/presentasi; logika domain belum ditambahkan pada milestone ini.

## Bentuk hasil yang direncanakan

- `package.json` dan lockfile Bun dengan skrip proyek yang disepakati di `ARCHITECT.md`.
- `tsconfig.json` strict dan konfigurasi Vite dengan alias `@/` serta `base: './'`.
- `index.html` dengan mount point game dan shell CSS untuk canvas yang dipusatkan, diskalakan dengan faktor integer, dan diberi letterbox bila rasio viewport tidak sesuai.
- `src/main.ts` sebagai bootstrap PixiJS. Inisialisasi renderer menggunakan resolusi internal 480×270, `antialias: false`, `roundPixels: true`, dan skala tekstur nearest. Tidak memasukkan GameLoop, SceneManager, input, atau gameplay; itu bagian M1 dan berikutnya.
- Struktur direktori minimum yang mengikuti `ARCHITECT.md`; folder fitur dibuat ketika diperlukan, bukan diisi file kosong tanpa fungsi.
- `README.md` yang menyatakan versi Bun yang benar-benar dipakai saat implementasi serta instruksi install, dev, typecheck, test, lint, format, dan build.
- Konfigurasi Vitest untuk tes di Node, ESLint untuk TypeScript, dan Prettier.

## Pertimbangan dan batasan

- `ARCHITECT.md` menetapkan PixiJS v8, tetapi PRD menyebut versi stabil terbaru. Implementasi akan memakai versi PixiJS v8 yang dipilih dari dokumentasi resmi saat pengerjaan dan mencatat versi terkunci di lockfile; perubahan major dari arsitektur tidak termasuk tanpa persetujuan.
- Contoh renderer di `ARCHITECT.md` menggunakan warna latar teknis. Warna tersebut bukan palet visual final; hindari menetapkannya sebagai keputusan seni.
- M0.6/M0.7 masih dibutuhkan agar kriteria selesai M0 secara keseluruhan tercapai. Penyelesaian M0.1–M0.5 saja tidak berarti seluruh M0 selesai.
- Bun dan Node perlu tersedia sesuai `ARCHITECT.md` (Vite dijalankan melalui Node). Versi Bun pada README diambil dari lingkungan aktual, bukan ditebak.

## Verifikasi dan kriteria selesai untuk irisan ini

1. Skrip yang didefinisikan tersedia dan dapat dijalankan melalui Bun.
2. `typecheck`, test Vitest, lint, dan build produksi berhasil.
3. Dev server menampilkan canvas game 480×270; ukurannya hanya berubah dengan kelipatan integer dan sisa viewport menjadi letterbox.
4. Build menggunakan path relatif dan dapat dipratinjau dari hasil produksi tanpa path aset absolut.
5. README mencantumkan versi Bun aktual dan perintah yang telah diverifikasi.

Kriteria ini menyelesaikan M0.1–M0.5 saja. Kriteria penuh M0 tetap menunggu pipeline aset dan prototipe visual M0.6–M0.7.

## Persetujuan

Dokumen ini perlu ditinjau sebelum implementasi dimulai. Perubahan setelah persetujuan yang mengubah cakupan atau keputusan arsitektur akan dibahas terlebih dahulu.
