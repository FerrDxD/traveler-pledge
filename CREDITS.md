# Kredit & Lisensi Aset

## Kode

Dibuat untuk proyek *A Traveler Pledge* (Demo MVP 0.1.0) dengan:

- [PixiJS](https://pixijs.com) v8 (MIT)
- [Howler.js](https://howlerjs.com) (MIT)
- [Zod](https://zod.dev) (MIT)
- [idb-keyval](https://github.com/jakearchibald/idb-keyval) (Apache-2.0)
- [Vite](https://vite.dev) (MIT), [TypeScript](https://www.typescriptlang.org) (Apache-2.0), [Vitest](https://vitest.dev) (MIT)

## Aset

Semua sprite, tileset, peta `.tmj`, musik, dan efek suara dibuat secara prosedural oleh
generator di folder `scripts/` (`gen-assets.ts`, `gen-maps.ts`) dan tidak memakai aset
berlisensi pihak ketiga. Jalankan `bun run assets` dan `bun run maps` untuk membangkitkan ulang.

## Font

Game memakai fallback `monospace` sistem. Font piksel (Press Start 2P / VT323) belum
dibundel (lihat catatan A-02 di dokumen desain); bila ditambahkan nanti, sertakan lisensi
OFL masing-masing font di folder ini.
