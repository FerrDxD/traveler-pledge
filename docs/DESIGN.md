# DESIGN.md: A Traveler Pledge

> Panduan arah visual dan UI untuk MVP *A Traveler Pledge*.
> Disusun berdasarkan PRD draf 8 dan ARCHITECT.md v1.0 (8 Desember 2026).

## 1. Tujuan dan Sumber

Dokumen ini menerjemahkan kebutuhan produk dan batasan teknis menjadi arahan visual yang bisa dipakai untuk membuat sprite, tileset, UI, efek, dan audio. PRD menentukan pengalaman dan fitur; `ARCHITECT.md` menentukan batasan implementasi. Dokumen ini tidak menetapkan detail cerita atau angka gameplay baru.

Untuk UI, sumber visualnya adalah mock WP-02 artefak desain: `design-wp02/gen.py` (spesifikasi) dan `design-wp02/png-wp04/` (12 layar pada resolusi internal 480×270); iterasi lebih lama di `design-wp02/png/` tidak dipakai. Folder itu **tidak dilacak git** (artefak kerja lokal), jadi spesifikasi yang mengikat di dalam repo adalah `src/ui/tokens.ts` (token/ukuran) dan `docs/implement/M6-validation.md` (catatan tata letak, kontras, dan pemeriksaan browser). Bila mock-nya tidak tersedia, pakai dua berkas itu sebagai acuan.

Jika ada perbedaan, ikuti PRD untuk kebutuhan produk dan `ARCHITECT.md` untuk keputusan teknis. Nilai yang belum disepakati ditandai sebagai **perlu diputuskan** atau **nilai awal**, bukan keputusan final.

## 2. Arah Kreatif

**Gambaran:** petualangan piksel top-down yang hangat dan mengundang rasa ingin tahu di dunia manusia, lalu terasa lebih asing dan berbahaya di dunia iblis. Gua menjadi jeda visual yang aman dan lega setelah perjalanan penuh ancaman.

Pemain mengikuti Regara, remaja yang ingin menjadi petualang. Tampilan harus membantu pemain membaca ruang, musuh, interaksi, dan tujuan dengan cepat; atmosfer tidak boleh mengorbankan kejelasan combat.

### Pilar visual

1. **Terbaca lebih dulu.** Siluet Regara, musuh, jalur, objek interaktif, dan efek serangan harus mudah dibedakan pada resolusi internal rendah.
2. **Hangat berhadapan dengan asing.** Guild dan hutan manusia terasa ramah; dunia iblis lebih gelap dan kontras. Gua aman tetap terbaca terang/lega dibanding area berbahaya.
3. **Detail yang mengundang eksplorasi.** Dekorasi, peti, pickup, pintu, dan petunjuk lingkungan membantu rasa menemukan sesuatu tanpa memenuhi layar.
4. **Konsisten sebagai satu dunia.** Gunakan ukuran piksel, outline, bayangan, perspektif, dan tingkat detail yang konsisten antar aset.

## 3. Gaya Seni dan Spesifikasi Aset

### Pixel art

- Perspektif: 2D top-down.
- Ukuran tile acuan: **16×16 px**. Tile 32×32 dapat dipakai untuk detail bila tetap serasi dengan grid dan skala karakter.
- Resolusi internal: **480×270 px**, rasio 16:9.
- Karakter: acuan sprite Regara **16×24 atau 16×32 px**, dengan arah atas, bawah, kiri, kanan.
- Animasi Regara mencakup diam, jalan, serang, dash, dodge, dan parry. Acuan PRD: jalan 4 frame; serang 3–4 frame. Jumlah frame aksi lain perlu disepakati saat pipeline aset dibuat.
- Palet terbatas, acuan PRD **16–32 warna**. Palet final dan aturan ramp warna belum ditetapkan.
- Gunakan tepi piksel tegas; hindari blur, subpixel movement, dan antialiasing pada aset pixel art.

### Komposisi dunia

- Petakan ground, dekorasi bawah entitas, collision, objek di atas pemain, dan objek interaktif sebagai lapisan terpisah sesuai konvensi Tiled di `ARCHITECT.md`.
- Jaga area gerak dan siluet penting tetap terbaca; dekorasi tidak boleh menyamarkan tile solid, pintu, pickup, atau aba-aba serangan.
- Objek yang berada di depan pemain (misalnya tajuk pohon/atap) boleh menutupi sprite, tetapi jangan menutupi UI atau indikator penting.
- Kedalaman entitas ditentukan dari posisi kaki/koordinat Y; hindari perubahan perspektif yang membuat urutan kedalaman tidak konsisten.

### Cakupan aset MVP

- 5 peta: guild, hutan, dua area dunia iblis (salah satunya mencakup dungeon kecil), dan gua aman.
- Regara dan animasi empat arah.
- NPC manusia prolog, tiga jenis musuh, serta satu boss mini.
- Tileset, objek interaktif/pickup, ikon item/equipment, panel UI, dan efek combat inti.
- Audio: 3–4 musik latar dan efek suara inti; musik/SFX dikerjakan bersama kolaborator.

Daftar ini adalah cakupan produk, bukan jumlah sprite atau ukuran atlas yang final. Batas atlas teknis yang tercatat di `ARCHITECT.md` adalah maksimal 2048×2048 px.

## 4. Bahasa Visual per Area

| Area | Suasana | Arahan visual |
|---|---|---|
| Guild | Aman, sosial, titik awal petualangan | Hangat dan jelas; hierarki visual membantu menemukan pemberi misi dan jalan keluar. |
| Hutan manusia | Petualangan awal dan tutorial | Hangat, alami, mudah dinavigasi; slime dan ancaman tutorial harus menonjol dari lingkungan. |
| Dunia iblis 1 | Asing dan berbahaya | Lebih gelap dan kontras daripada dunia manusia; pertahankan keterbacaan jalur serta telegraph musuh. |
| Dunia iblis 2 / dungeon | Ancaman meningkat | Boleh lebih padat/tegang, tetapi ruang serangan, pintu, dan objek penting tetap terbaca. |
| Gua | Tempat aman, save, istirahat | Beri rasa lega dan aman melalui komposisi serta kontras terhadap area berbahaya; api unggun menjadi titik fokus interaksi. |

Warna spesifik per area **belum ditentukan**. Tetapkan swatch setelah uji sprite dan tileset bersama kolaborator; jangan menganggap contoh warna teknis renderer sebagai palet merek.

## 5. Rendering dan Gerak Piksel

- Gunakan resolusi internal 480×270 dan tile 16×16 sebagai baseline arsitektur.
- Scale canvas dengan faktor integer; ruang sisa menjadi letterbox. Target CSS `image-rendering: pixelated`.
- Tekstur memakai nearest-neighbor, antialiasing nonaktif, dan pembulatan piksel aktif sesuai `ARCHITECT.md`.
- Gerak kamera dan sprite dibulatkan ke piksel untuk menghindari shimmer.
- Siang/malam menggunakan overlay warna/alpha sederhana yang mengikuti jam dalam game. Intensitas dan warna overlay perlu diuji agar tidak mengaburkan kontras gameplay.
- Efek hit flash, guncangan layar ringan, damage number, serta telegraph serangan harus singkat dan tidak menutupi pembacaan posisi. Sediakan opsi mengurangi guncangan layar sesuai PRD.

## 6. Prinsip UI dan Interaksi

UI berada di lapisan presentasi di atas dunia dan menggunakan gaya panel sederhana, font piksel yang terbaca, serta ikon konsisten. Detail dekoratif UI harus lebih tenang daripada elemen permainan aktif.

### HUD

Tampilkan informasi yang dibutuhkan selama eksplorasi/combat:

- HP dan stamina.
- Indikator cooldown dodge sempurna.
- Jam dalam game.
- Tiga slot tas.
- Indikator pasif lifesteal saat senjata aktif memilikinya (contoh `♥ LIFESTEAL 20% · 4/dtk`), berkilau hijau singkat saat heal terjadi.

Gunakan bentuk/ikon/label selain warna untuk membedakan status. Nilai tepat ukuran HUD, posisi final, dan warna status perlu diputuskan lewat prototipe pada resolusi internal.

**Status M6:** tata letak HUD/panel mengikuti mock UI `design-wp02/png-wp04/` (12 layar, 480×270 internal) dan token di `src/ui/tokens.ts`. HP/stamina memakai kolom label tetap supaya dua baris rata; chip jam menampilkan glyph fase + `Malam · Hari 1 · 21:00`; indikator dodge menulis `DODGE SIAP` / `BARU TERPAKAI` / `DODGE <n>s`; tiga slot tas 36px dengan badge qty/maks yang memakai warna aksen + angka. Detail pemeriksaan di `docs/implement/M6-validation.md`.

### Dialog dan panel

- Dialog menampilkan nama pembicara, teks dengan efek mengetik, potret opsional, dan pilihan jawaban bila tersedia.
- Monolog Regara, catatan, dan jurnal menggunakan pola teks yang konsisten agar tetap terasa bagian dari UI naratif.
- Jurnal memakai hierarki bertingkat: judul panel `Jurnal` di tengah, baris meta (nomor catatan di kiri, progres `n/total terkumpul` di kanan), judul catatan beraksen yang membungkus bila panjang, garis pemisah, lalu isi catatan. Isi yang melebihi tinggi area dibagi ke halaman dengan indikator `x/y` di footer; `↑↓` berpindah halaman dan `←→` memindahkan fokus tombol. Tidak ada pesan tambahan yang menumpuk di atas isi atau tombol.
- Panel inventori, quest log, menu jeda, dan pengaturan mengikuti grid, padding, tipografi, dan gaya bingkai yang sama.
- Teks Bahasa Indonesia menjadi bahasa MVP. Struktur string harus mendukung lokalisasi di masa depan; hindari menanam teks dalam aset gambar bila teks dinamis.

### Input dan umpan balik

- Kontrol keyboard default dan remapping mengikuti tabel input di `ARCHITECT.md`.
- Kontrol sentuh (perangkat mobile): overlay DOM tetap di atas kanvas, dengan joystick 8 arah di kiri-bawah, tombol Skill di kanan-atas (ikon SVG), tombol aksi bulat Dash di kiri-bawah, dan tombol Serang/Interaksi di kanan-bawah (ikonnya berganti pedang ↔ gelembung bicara sesuai ada yang bisa diajak interaksinya). Tombol cepat Item 1–3 di atas kelompok tombol aksi, serta tombol menu Tas/Jeda di kanan-atas. Gaya mengikuti palet UI: latar gelap transparan, garis tepi `fg` redup, dan keadaan ditekan memakai aksen terang; label tetap untuk Dash, Tas, Jeda, dan Item n; tombol Serang/Interaksi dan Skill memakai ikon SVG dengan `aria-label` berisi nama aksinya.
- Tombol cepat item menampilkan jumlah item di slotnya (`Item 1 ×3`). Saat slot kosong, tombol hanya menulis `Item 1`–`Item 3` dan diredupkan (opacity 0,45, tepi dan teks lebih redup) agar isi tas terbaca sekilas tanpa membukanya; tombol tetap bisa ditekan dan memunculkan pesan "Slot kosong.".
- Overlay hanya tampil di perangkat mobile (pointer utama kasar: hp/tablet) dan tersembunyi di desktop — termasuk desktop dengan layar sentuh. Semua tombol memakai `touch-action: none` dan menghormati `env(safe-area-inset-*)`.
- Aksi sentuh sama dengan keyboard: joystick memetakan ke `move_*` dengan deadzone 10 px (satu langkah fokus per tekan di menu), Interaksi mengonfirmasi/melanjutkan, Item 1–3 memakai item tas slot 1–3, Tas membuka tas, Jeda membuka panel jeda atau kembali. Remap tombol keyboard dilewati di perangkat sentuh, jadi baris "Petakan Ulang Tombol" tidak ditampilkan.
- Beri umpan balik visual/audio yang konsisten untuk serangan, parry, dodge, menerima damage, pickup, interaksi, dan kegagalan tas penuh.
- Lifesteal yang memulihkan HP menampilkan angka `+N HP` hijau, cincin hijau kecil, dan beberapa kilau plus yang naik dari Regara; chip pasif di HUD ikut berkilau singkat saat heal terjadi.
- Efek status pada pemain (mis. lumpuh dari boss) ditandai dengan teks mengambang ("LUMPUH!"), toast, dan perubahan tint Regara — bukan hanya warna, sesuai aturan status di atas.
- Telegraph semua serangan musuh dengan jelas agar pemain punya kesempatan memahami waktu dodge/parry.
- Audio baru mulai setelah interaksi pengguna pertama, sesuai kebijakan autoplay browser.

## 7. Tipografi, Ikon, dan Palet

- **Tipografi:** font piksel yang terbaca adalah arahan PRD; nama font, ukuran, dan lisensi **belum diputuskan**. Uji keterbacaan pada resolusi internal dan ukuran tampilan browser yang umum.
  - **Status M6:** mock menamai *Press Start 2P* (display 16) dan *VT323* (body 14/meta 12/micro 10). **Kedua font belum di-bundle dan lisensinya belum diverifikasi (A-02)** — `src/ui/tokens.ts` hanya menamai keluarga tersebut dengan fallback monospace, dan tidak ada klaim lisensi sampai dicatat di `CREDITS.md`.
- **Palet:** palet terbatas 16–32 warna merupakan acuan PRD, bukan daftar warna final. Bangun swatch terpisah untuk dunia manusia, dunia iblis, gua, UI, dan status gameplay setelah validasi visual.
  - **Status M6:** palet UI saja yang dikunci dari mock (canvas, surface, fg, metadata, on-accent/on-danger, accent, danger, border muted, world/world-alt/world-deep; radius sudut 0). Palet bioma tetap provisional dan tidak boleh diambil dari token UI ini.
- **Ikon:** bentuk sederhana dan konsisten; ikon slot harus terbaca pada ukuran kecil. Jangan mengandalkan warna saja untuk menyampaikan jenis item/status. Aturan umum: ikon tidak boleh satu-satunya pembeda; di panel, bentuk dan teks tetap tersedia.
  - **Status skill aktif:** ikon skill memakai SVG vektor duotone per skill dengan warna dari token UI; bentuk utama tetap unik di ukuran kecil, dan tombol ikon-only menyertakan `aria-label` berisi nama aksinya.
- Catat sumber dan lisensi aset pihak ketiga di `CREDITS.md`. Aset gratis hanya placeholder prototipe, kecuali lisensi dan atribusinya sudah dipastikan.

## 8. Audio

- Musik latar dibedakan per area (target 3–4 track untuk MVP).
- Efek suara pendek dan jelas untuk aksi, UI, dan combat; hindari menutupi telegraph atau umpan balik penting.
- Nuansa musik dapat mengikuti kontras hangat/asing pada arah visual, tetapi komposisi dan instrumen final ditentukan bersama kolaborator.
- Sediakan pengaturan volume musik dan SFX. Inisialisasi playback setelah input pengguna pertama.

## 9. Aksesibilitas dan Keterbacaan

- Remapping tombol wajib tersedia.
- Teks harus terbaca pada ukuran layar sasaran; jangan membuat font pixel terlalu kecil hanya demi estetika.
- Sediakan opsi mengurangi screen shake.
- Jangan sampaikan informasi penting hanya lewat warna atau efek suara; gabungkan bentuk, ikon, teks, animasi/telegraph, atau indikator lain.
- Jaga indikator HP, stamina, cooldown, pilihan dialog, dan status interaksi cukup kontras terhadap latar.
- Kontrol sentuh tersedia untuk perangkat mobile. Remap tombol keyboard tidak ditampilkan di perangkat sentuh; tombol sentuh memakai aksi tetap. Target sentuh sengaja besar (tombol aksi 66–86 px, joystick 128 px, tombol cepat item 34 px tinggi) dan tidak mengandalkan warna saja (label teks dan keadaan terang saat ditekan).
- Gamepad bersifat opsional di MVP.

Kontras warna dan ukuran minimum spesifik belum ditetapkan dalam PRD/arsitektur; validasi pada build dan perangkat target sebelum rilis.

## 10. Batas Teknis yang Mempengaruhi Desain

- Renderer PixiJS v8, TypeScript strict, Vite; aplikasi adalah demo web untuk browser desktop dan perangkat sentuh mobile.
- Area dimuat secara lazy dan aset area dilepas saat berpindah. Hindari desain yang mensyaratkan seluruh dunia berada di memori sekaligus.
- Target performa: 60 FPS di laptop menengah, 30+ FPS pada perangkat low-end; waktu muat awal di bawah 5 detik dan aset awal di bawah 15 MB.
- Tile statis dapat diculling/digabung per chunk; efek berulang memakai pooling sesuai arsitektur.
- UI dan render termasuk lapisan presentasi; combat, quest, inventori, dan save tidak boleh bergantung pada objek PixiJS.
- Build harus bekerja sebagai HTML5 embed itch.io dengan path aset relatif.

## 11. Hal yang Perlu Diputuskan / Divalidasi

1. Palet final dan aturan ramp warna tiap bioma.
2. Font pixel, ukuran teks UI, dan lisensi.
3. Ukuran sprite final Regara, NPC, musuh, serta jumlah frame animasi aksi selain acuan jalan/serang.
4. Tata letak HUD dan panel pada resolusi 480×270 serta perilaku letterbox. _(M6: tata letak HUD/panel mengikuti mock, telah diverifikasi di browser pada 480×270 dan skala integer; tetap ditinjau ulang setelah font final masuk.)_
5. Bentuk/warna telegraph dan efek combat setelah diuji dengan latar tiap area. _(M6: telegraph memakai outline gelap + putih dan tetap terbaca saat shake aktif/terkurangi.)_
6. Skema penamaan, format ekspor atlas, dan pipeline Aseprite yang disepakati kolaborator.
7. Kriteria keterbacaan/kontras praktis pada browser dan skala integer yang tersedia. _(M6: rasio kontras token UI dihitung terhadap latar manusia/iblis/gua dan seluruh pasangan teks di atas ambang AA; ambang final tetap perlu playtest.)_
8. Tata letak dan ukuran overlay sentuh di perangkat fisik. _(Sudah dicek di emulasi Pixel 7 lanskap 844×390 dan potret 390×844: semua tombol masuk layar; validasi di perangkat fisik tetap perlu.)_

Keputusan ini tidak menghalangi prototipe Fase 0; gunakan aset placeholder sementara dan ganti setelah pipeline visual disepakati.

## 12. Referensi

- `docs/PRD.md` — visi produk, scope MVP, fitur, kebutuhan visual/audio, aksesibilitas, dan target performa.
- `docs/ARCHITECT.md` — resolusi internal, rendering piksel, layer peta, struktur UI/render, pemuatan aset, dan batasan implementasi.
