# Validasi M7 — Integrasi, Runtime, dan Build

Tanggal: 17 Desember 2026

## Pemeriksaan

- `bun run typecheck`, `bun run test` (97 lulus), `bun run build` — lulus.
- Uji runtime browser (Chromium headless via Playwright terhadap `bun run dev`, perangkat lunak
  render SwiftShader): seluruh alur berikut dijalankan tanpa error konsol/halaman.
  - Menu → Game Baru → dialog intro → gerak (W) → bicara Master Guild → terima quest.
  - Hutan: serang slime sampai mati (XP, level naik, quest pertama selesai), portal terbuka.
  - Dialog portal → pindah area ke `demon_1` (fade + autosave), dialog masuk dunia iblis,
    quest otomatis aktif.
  - Jeda (Esc), Tas (I), Quest Log, Jurnal; semua overlay bisa dibuka/ditutup.
  - Simpan manual slot 1 → muat ulang halaman → Lanjutkan → Slot 1 memuat area, level, flag, tas.
  - Peti Pedang Besi (auto-equip, ATK naik), gerbang terkunci → dialog terkunci → peti kunci →
    buka gerbang (kunci terpakai), dialog bos.
  - Pertarungan bos: bar HP bos hanya muncul saat engaged; bos mati → quest bos selesai,
    hadiah daging bakar.
  - Gua: `cave_found`, catatan muncul + jurnal terbuka, api unggun menyala → panel masak/istirahat,
    masak mengubah daging mentah → bakar, istirahat memicu autosave.
  - Pengaturan: navigasi, ubah volume, toggle guncangan, remap tombol (Gerak atas → U),
    penolakan bentrok, kembali ke default; tombol baru langsung dipakai di dunia.
  - Ekspor JSON (slot 1) → Impor ke slot 2 berhasil; game over → Muat Simpanan Terakhir pulih.
  - Kembali ke menu (slot dilepas), layar Kredit, Kembali.
  - Tombol cepat item: `1` memakai Daging Aneh Bakar (HP +30), `2` memakai Daging Aneh mentah
    (keracunan, HP berkurang berkala).

## Perbaikan yang ditemukan saat validasi

- `meta.image` atlas spritesheet salah path → diperbaiki di generator.
- `DialogScene` menggambar ulang setelah destroy saat dialog selesai → guard `done`.
- Dialog yang terbuka saat fade-in membekukan layar hitam → fade diselesaikan saat dialog dibuka.
- Tata letak pilihan dialog menimpa teks → kotak dialog dihitung dari tinggi teks.
- Prompt interaksi tetap terlihat di belakang dialog/overlay → disembunyikan.
- Teks slot tas kosong meluber → diganti tanda strip.
- `SettingsView` memindahkan `hintText` ke `content` sehingga ikut terhapus saat rebuild → urutan anak diperbaiki.
- Rebuild setelah operasi async pada view yang sudah dihancurkan → guard `destroyed`.
- Pesan impor hilang setelah rebuild menu → disimpan sebelum rebuild.
- Bar HP bos muncul sejak masuk area → hanya saat engaged atau terluka.
- Tombol cepat item 1/2/3 belum terhubung → dihubungkan ke `useBagItem`.
- Properti `name` Pixi yang usang → diganti `label` / `getChildByLabel`.

## Belum diverifikasi

- Suara tidak dapat didengar di lingkungan headless (Howler dimuat tanpa error, pemanggilan SFX/musik berjalan).
- Ukuran font/kerapian teks pada font piksel kustom belum diuji karena font belum dibundel (A-02).
