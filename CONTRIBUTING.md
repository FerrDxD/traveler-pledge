# Contributing to A Traveler Pledge

Terima kasih sudah mau membantu. Proyek ini adalah MVP game piksel 2D top-down
single-player yang berjalan penuh di browser (tanpa backend). Dokumen produk &
teknis yang Mengikat: [`AGENTS.md`](AGENTS.md), [`docs/PRD.md`](docs/PRD.md),
[`docs/ARCHITECT.md`](docs/ARCHITECT.md), dan [`docs/DESIGN.md`](docs/DESIGN.md).

Dengan berpartisipasi di repo ini kamu setuju mengikuti
[Code of Conduct](CODE_OF_CONDUCT.md) kami.

## Setup

Prasyarat: [Bun](https://bun.sh) 1.3+ (diuji dengan 1.3.14).

```bash
bun install
bun run dev        # http://localhost:3001
```

Perintah yang dipakai tiap kali ada perubahan kode:

| Perintah | Fungsi |
| --- | --- |
| `bun run typecheck` | `tsc --noEmit` (strict) — wajib bersih |
| `bun run test` | Vitest (domain/pure logic + adapter sentuh) |
| `bun run maps` | regenerasi `.tmj` dari `scripts/gen-maps.ts` |
| `bun run assets` | regenerasi sprite/tileset/audio ke `public/assets/` |
| `bun run build` | typecheck + bundle produksi |

## Aturan kerja

1. **Logika domain tetap bebas PixiJS.** Semua yang bisa diuji tanpa browser
   (damage, AI, save, quest, model HUD) tinggal di `src/` di luar
   presentation/render. PixiJS hanya untuk layer presentasi.
2. **Konten data-driven.** Item, musuh, serangan, quest, dialog, catatan, dan
   area didefinisikan di `src/data/*.json` dan divalidasi dengan skema Zod di
   batas (lihat `src/content/schema.ts`). Schema simpanan berversi; perubahan
   persisted data harus menyebut implikasi migrasi sebelum implementasi.
3. **Peta itu generated, bukan diedit langsung.** Edit `scripts/gen-maps.ts`
   lalu jalankan `bun run maps`; commit keduanya (`scripts/gen-maps.ts` +
   `public/assets/maps/*.tmj`).
4. **Keterbacaan & aksesibilitas.** Jaga keterbacaan piksel-art dan telegraph
   serangan; hindari efek visual yang menutupi gameplay; kontrol harus bisa
   dipetakan ulang dan hormati opsi kurangi guncangan layar.
5. **Jangan mengarang angka/aset.** Nilai gameplay, warna palet, lisensi aset,
   dan font mengikuti dokumen; placeholder harus diberi label jelas.
6. **Perbarui dokumentasi** saat keputusan yang terkirim, perilaku yang terlihat
   pengguna, atau kontrak teknis berubah (PRD/ARCHITECT/DESIGN).

## Konvensi commit & branch

- Ikuti **Conventional Commits**: `feat(scope): …`, `fix(scope): …`,
  `docs(scope): …`, `chore(scope): …`.
- Nama branch: `feat/…`, `fix/…`, `docs/…`, `chore/…` (mis.
  `feat/touch-controls`, `fix/boss-door`).
- **Tidak boleh** menambahkan baris atribusi tool/bot ke pesan commit (mis.
  "Generated with …", "Co-Authored-By: <bot>"). Kredit mesin bukan bagian dari
  riwayat proyek ini.
- Commit kecil dan bertema satu hal; sertakan test untuk perubahan perilaku
  logika domain.

## Scope MVP

Single-player, browser desktop-first, progres lokal di browser — tanpa akun,
cloud save, multiplayer, farming, crafting, atau monetisasi. Ide di luar itu
masuk ke backlog, bukan ke implementasi saat ini.

## Melaporkan masalah

- Bug/permintaan fitur → GitHub Issues, sertakan langkah reproduksi, browser/OS,
  dan area terkait (`demon_2`, `save`, `touch`, dst).
- Celah keamanan → jangan pakai Issues publik; ikuti
  [SECURITY.md](SECURITY.md).

## Lisensi

Dengan berkontribusi, kamu setuju bahwa kontribusimu dilisensikan di bawah
[GNU GPL-3.0](LICENSE), sama dengan proyek ini. Copyright holder tercatat di
bagian atas [LICENSE](LICENSE).