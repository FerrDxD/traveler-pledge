# Milestone A Traveler Pledge

> Rencana milestone MVP disusun dari [`docs/ARCHITECT.md`](docs/ARCHITECT.md) dan [`docs/DESIGN.md`](docs/DESIGN.md). Milestone menjelaskan urutan implementasi; nilai yang masih ditandai asumsi/nilai awal di dokumen sumber tetap perlu divalidasi, bukan dianggap keputusan final.

## Prinsip pelaksanaan

- Jaga domain dan simulasi tetap bebas dari PixiJS; UI/render hanya pada lapisan presentasi.
- Gunakan data konten tervalidasi dan save JSON berversi.
- Setiap task ditandai selesai setelah kriteria verifikasinya terpenuhi. Tambahkan/update tes logika murni saat relevan.
- Aset sementara boleh dipakai untuk prototipe; catat placeholder dan jangan menganggap lisensinya final.

## M0 — Fondasi proyek dan pipeline visual

- [x] **M0.1** Inisialisasi proyek TypeScript strict, Vite, Bun, dan lockfile.
- [x] **M0.2** Tambahkan skrip dev, build, typecheck, test (Vitest), lint, dan format.
- [x] **M0.3** Konfigurasikan alias, path relatif untuk build, dan struktur folder sesuai arsitektur.
- [x] **M0.4** Buat bootstrap PixiJS pada resolusi internal 480×270 dengan nearest scaling, pixel rounding, antialias nonaktif, integer scaling, dan letterbox.
- [x] **M0.5** Catat versi Bun serta cara menjalankan proyek di README.
- [ ] **M0.6** Konfirmasi pipeline ekspor sprite/atlas bersama kolaborator; catat format dan lisensi aset di `CREDITS.md`. _(Draf usulan tersedia di `docs/ASSET-PIPELINE.md`; menunggu konfirmasi kolaborator.)_
- [x] **M0.7** Prototipe placeholder Regara dan tile acuan 16×16; validasi keterbacaan pada skala browser tanpa mengunci palet final sebelum disepakati. _(Prototipe sementara digambar secara deterministik di `WorldScene`; inspeksi browser pada canvas 480×270 selesai, bukan aset final.)_

**Selesai bila:** aplikasi berjalan di browser, build statis berhasil, skala piksel terbaca, dan pipeline aset/placeholder terdokumentasi.

## M1 — Core engine dan layanan

- [x] **M1.1** Implementasikan `Game`, registry `Services`, antarmuka `Scene`, dan bootstrap aplikasi.
- [x] **M1.2** Implementasikan `GameLoop` fixed timestep 60 update/detik, batas delta, waktu simulasi, dan render interpolation.
- [x] **M1.3** Implementasikan `SceneManager` berbasis stack dan lifecycle scene.
- [x] **M1.4** Implementasikan `EventBus` bertipe beserta unsubscribe; pastikan event sinkron tidak menyebabkan perubahan koleksi yang sedang diiterasi.
- [x] **M1.5** Implementasikan `GameClock` dan pengujian logika waktu.
- [x] **M1.6** Siapkan `BootScene`, `MenuScene`, `WorldScene`, `PauseScene`, dan `DialogScene` sebagai kerangka navigasi.
- [x] **M1.7** Implementasikan `InputManager`, binding default keyboard, remapping, dan `InputBuffer` dengan timestamp simulasi.
- [x] **M1.8** Pastikan unit test domain/simulasi berjalan di Node tanpa browser dan tanpa impor PixiJS.

**Selesai bila:** game dapat boot ke menu dan berpindah antar scene; loop deterministik dan input dapat diuji terpisah dari rendering.

## M2 — Konten, data, dan aset runtime

- [x] **M2.1** Definisikan skema Zod untuk item, equipment, enemy, attack, status, recipe, quest, note, dialog, area, dan konfigurasi combat.
- [x] **M2.2** Implementasikan `ContentRepository` untuk parse, validasi, pemeriksaan integritas referensi, dan akses berdasarkan ID.
- [x] **M2.3** Tambahkan data konten MVP awal dengan ID konsisten; tandai nilai yang masih placeholder.
- [x] **M2.4** Tetapkan manifest bundle `boot`, `core`, dan bundle per area.
- [x] **M2.5** Implementasikan `AssetLoader` untuk load/unload bundle area secara lazy.
- [x] **M2.6** Tampilkan error boot yang jelas ketika konten gagal divalidasi.
- [ ] **M2.7** Siapkan loader/konverter atlas dari format ekspor yang disepakati.

**Selesai bila:** konten yang valid dapat dimuat dan referensi rusak ditolak dengan pesan yang bisa ditindaklanjuti.

## M3 — Dunia, peta, dan gerak

- [x] **M3.1** Implementasikan parser Tiled `.tmj` ke struktur map internal. _(Parser pure dan tervalidasi; layer khusus dan interpretasi objek tetap di M3.2.)_
- [x] **M3.2** Implementasikan layer `ground`, `decor`, `collision`, `above`, dan objek `objects` sesuai konvensi arsitektur. _(Interpreter murni memvalidasi layer dan objek konvensi proyek; rendering/ECS tetap di milestone berikutnya.)_
- [x] **M3.3** Implementasikan `World`, entity, komponen inti, query, dan factory pemain.
- [x] **M3.4** Implementasikan `MovementSystem`, collision AABB berbasis grid, serta tes tabrakan batas dan tile solid.
- [x] **M3.5** Implementasikan `Camera` dan `CameraSystem`, mengikuti pemain dengan posisi piksel bulat dan batas peta.
- [x] **M3.6** Implementasikan render tile dan entity; urutkan entity berdasar posisi kaki/Y. _(Renderer tile/entity sementara terhubung ke `WorldScene`; urutan kedalaman memakai posisi kaki/Y dengan ID stabil untuk tie-break. Peta, warna, dan siluet tetap placeholder.)_
- [x] **M3.7** Implementasikan culling/chunk untuk tile yang terlihat kamera dan pooling efek yang berulang. _(Tile digabung per chunk 8×8 dan chunk di luar range kamera disembunyikan; `ObjectPool` dipakai untuk Graphics tile placeholder dengan kapasitas eksplisit.)_
- [x] **M3.8** Implementasikan `AreaManager` dengan fade, spawn tujuan, dan cleanup view/texture. _(Transisi terserialisasi: fade-out → load bundle/peta → validasi spawn → swap view → dispose/unload lama → fade-in; kegagalan load/spawn mengembalikan area sebelumnya. Terhubung ke pintu placeholder `WorldScene`.)_
- [x] **M3.9** Buat lima peta MVP: guild, hutan, demon_1, demon_2 dengan dungeon kecil, dan gua aman. _(Lima peta placeholder di `public/assets/maps/` lolos parse/interpretasi Tiled, terhubung lewat pintu timbal-balik guild↔forest↔demon_1↔demon_2 dan forest↔gua, dengan campfire di gua dan sub-area dungeon di demon_2; dimuat lazy per area oleh `WorldScene`.)_
- [x] **M3.10** Validasi jalur, tile solid, pintu, objek interaktif, dan keterbacaan siluet pada tiap area. _(Validasi otomatis BFS footprint pemain melintasi kelima area plus inspeksi browser berjalan kaki menembus pintu guild→forest→gua/demon_1→demon_2/dungeon; dua defect pintu ditemukan dan diperbaiki — lihat `docs/implement/M3-validation.md`. M3.3–M3.10 selesai.)_

**Selesai bila:** pemain bisa bergerak dan berpindah area di lima peta; collision dan kedalaman visual terbaca.

## M4 — Combat dan AI

- [x] **M4.1** Implementasikan definisi dan lifecycle serangan `windup → active → recovery`, hitbox terkunci, dan telegraph. _(Module murni `AttackInstance` dengan hitbox terkunci di awal windup per arah hadap, fase berbasis waktu simulasi, dan state `cancelled` untuk parry; bentuk telegraph mengikuti `telegraph` pada definisi serangan.)_
- [x] **M4.2** Implementasikan kalkulasi damage deterministik dengan RNG terinjeksi dan pengujian. _(Formula PRD `max(1, atk-def)` dengan variasi dari RNG terinjeksi; seeded RNG mulberry32 deterministik disediakan untuk gameplay.)_
- [x] **M4.3** Implementasikan state machine pemain untuk gerak, serang, dash, hurt, dan dead. _(Komponen `health`/`stamina`/`combatant`/`playerControl`/`knockback`, `PlayerControlSystem` mengikuti diagram ARCHITECT, dan `CombatSystem` menerapkan fase serangan, damage satu kali per target, knockback, hurt, dan kematian.)_
- [x] **M4.4** Implementasikan threat evaluator murni untuk menilai serangan terhadap timestamp tekan input. _(Query murni berbasis `pressedAtMs`: serangan windup lawan yang hitbox-nya mengenai hurtbox dalam jendela waktu; batas inklusif diuji, press tepat saat hit sudah terlambat.)_
- [x] **M4.5** Implementasikan dash biasa, biaya stamina, cooldown, dan input buffer. _(Dash memakai timestamp tekan terbuffer untuk kesiapan cooldown, memotong stamina sekali pakai, dan mengunci kecepatan dash per arah input/hadap; tidak ada regenerasi stamina yang dikarang karena belum ada di data konten.)_
- [x] **M4.6** Implementasikan perfect dodge, i-frames, cooldown, dan slow 80% selama durasi data; slow tidak menumpuk. _(Press dash terbuffer di dalam jendela ancaman menjadi perfect dodge: i-frames dari timestamp tekan, cooldown sempurna dari timestamp tekan, dan slow `ignore`-stack hanya ke musuh engaged yang diteruskan pemanggil.)_
- [x] **M4.7** Implementasikan parry, pembatalan serangan, knockback, stagger, dan serangan biasa saat tak ada ancaman valid. _(Press attack terbuffer di jendela parry membatalkan serangan lawan, knockback penyerang menjauhi pemain, dan men-stagger musuh; di luar jendela press yang sama memulai serangan biasa.)_
- [x] **M4.8** Implementasikan status effect system (modifier dan DoT) berdasarkan data. _(Helper murni stack `ignore`/`refresh` plus `StatusEffectSystem` ECS: tick DoT menghormati i-frames, multiplier kecepatan modifier tersedia untuk konsumen gerak, dan timing serangan tidak diubah status.)_
- [x] **M4.9** Implementasikan AI musuh: idle/patrol/chase/windup/attack/recover/stagger/dead, target pemain, dan musuh engaged. _(State machine mengikuti diagram ARCHITECT dengan steering langsung + collision sistem; engaged = menarget pemain dalam chase/windup/attack/recover/stagger. Geometri hitbox `reach` ditafsirkan sebagai jarak tepi pemilik ke pusat hitbox agar serangan jarak dekat mengenai target.)_
- [x] **M4.10** Tambahkan telegraph yang jelas serta umpan balik visual/audio untuk serang, parry, dodge, dan menerima damage. _(Loop combat terhubung di `WorldScene` dengan spawn musuh dari objek peta; telegraph windup pulsing/active solid per bentuk data, damage number dan hit flash ter-pool, outline lambat untuk musuh slowed, serta blip synth WebAudio untuk serang/hit/parry/dodge/hurt.)_
- [x] **M4.11** Uji combat di latar terang/gelap dan sesuaikan keterbacaan efek tanpa mengubah nilai gameplay yang belum disepakati. _(Kontras WCAG outline telegraph ≥3:1 di semua warna placeholder terang/gelap teruji otomatis; telegraph kini ber-outline hitam+putih dan pulse lebih kuat — hanya presentasi yang berubah, nilai gameplay tidak. Bukti browser di `docs/implement/M4-validation.md`.)_

**Selesai bila:** loop combat dapat dimainkan, telegraph terbaca, dodge/parry ditentukan timestamp simulasi, dan aturan penting memiliki tes.

## M5 — Inventori, interaksi, quest, dan narasi

- [x] **M5.1** Implementasikan `Bag` tiga slot, stack maksimum dari data, penambahan parsial, penghapusan, dan tes tas penuh. _(Isi stack yang ada dulu lalu slot kosong; nilai kembali jumlah yang tersimpan sehingga pickup parsial bisa disisakan di dunia.)_
- [x] **M5.2** Implementasikan equipment weapon/armor pada slot khusus dan perhitungan stat pemain. _(Slot khusus terpisah dari tas; stat akhir = base + bonus equipment disinkronkan ke komponen combatant pemain, starter set provisional terpasang di `WorldScene`.)_
- [x] **M5.3** Implementasikan pickup dunia; item yang gagal masuk tas tetap berada di dunia dan memberi umpan balik. _(Drop musuh di-roll dari data saat mati, pickup disentuh untuk diambil sebagian/penuh ke tas dengan sisa tetap di dunia, event `item:picked`/`item:pickupFailed` + popup `TAS PENUH` tanpa spam.)_
- [x] **M5.4** Implementasikan `InteractionSystem` untuk NPC, pintu, trigger, pickup, catatan, peti, dan campfire. _(Interactable terdekat dalam jangkauan merutekan tiap jenis ke hook/pickup/journal; objek peta diselaraskan dengan konten — trigger guildmaster + monolog Regara dan empat note pada area kontennya. Pintu tetap tersentuh-jalan seperti M3.10.)_
- [x] **M5.5** Implementasikan dialog/monolog, pilihan, efek flag, dan panel teks Bahasa Indonesia yang mendukung string dinamis. _(State machine dialog murni dengan pilihan terfilter kondisi flag/item/time, efek `setFlag` saat masuk node, dan interpolasi `{param}`; `DialogScene` menampilkannya dengan advance E dan pilihan tombol angka.)_
- [x] **M5.6** Implementasikan quest log dan `QuestSystem` berbasis event untuk objective kill/reach/talk/collect_note. _(Quest diterima otomatis saat dialog giver berakhir; kill/reach/talk/collect_note/collect/deliver diproses dari event bus dengan xp/item rewards dan event quest terpisah. `area:entered` kini dipancarkan `WorldScene`.)_
- [x] **M5.7** Implementasikan journal dan empat catatan yang terkunci sampai flag `cave_found` aktif. _(Keempat note konten mensyaratkan `cave_found` yang disetel saat pertama memasuki gua; journal mencatat urutan koleksi dan mengembalikan sisa entri, ditampilkan sebagai popup saat catatan gua diambil.)_
- [x] **M5.8** Implementasikan makanan mentah (efek poison), makanan matang (pemulihan), resep, dan proses memasak di campfire. _(Makan memakai efek `use` dari data — heal ter-clamp dan poison via status system, hanya terkonsumsi bila efeknya berlaku; memasak memakai timer resep dengan input terpotong di awal dan overflow output dilaporkan untuk menjadi pickup.)_
- [x] **M5.9** Implementasikan api unggun hanya di area aman, termasuk interaksi pertama untuk menyalakan. _(Interaksi pertama menyetel flag `campfire_lit:<area>` hanya di area `safe`; siklus menu placeholder sesudahnya: masak bila membawa bahan, makan bila lapar, lalu istirahat pulih penuh.)_
- [x] **M5.10** Uji alur prolog: misi berburu slime, eksplorasi, menemukan gua, dan membuka catatan sesuai prasyarat. _(Test integrasi sistem menelusuri dialog guild → berburu 3 slime → gua ditemukan → catatan gua → masak & makan di campfire; smoke browser mengonfirmasi dialog guildmaster, campfire menyala, dan popup sisa catatan. M5.1–M5.10 selesai.)_

**Selesai bila:** alur konten dapat dimainkan dengan pickup, tas, quest, dialog, jurnal, dan memasak yang sesuai aturan data.

## M6 — UI, HUD, audio, dan aksesibilitas

- [x] **M6.1** Bangun HUD HP, stamina, cooldown dodge sempurna, jam, dan tiga slot tas. _(`HudView` menempel di atas dunia dan disegarkan tiap frame dari `hudModel`; HP/stamina memakai kolom label tetap supaya dua baris rata tanpa mengukur teks saat runtime.)_
- [x] **M6.2** Bangun panel tas, quest log, menu jeda, pengaturan, dan dialog dengan grid/padding/tipografi konsisten. _(Satu set primitif di `src/ui/primitives.ts` dipakai semua panel; overlay memakai `blocksRender = false` supaya dunia tetap terlihat di belakang dim overlay.)_
- [x] **M6.3** Uji font, ukuran teks, tata letak HUD/panel, dan perilaku letterbox pada resolusi internal serta skala browser sasaran. _(Diverifikasi di browser pada 480×270 dan skala integer 2×/3×; ukuran canvas selalu kelipatan buffer internal. Font `Press Start 2P`/`VT323` masih placeholder dengan lisensi belum terverifikasi (A-02) — lihat `docs/implement/M6-validation.md`.)_
- [x] **M6.4** Pastikan status tidak dibedakan lewat warna saja; sertakan bentuk, ikon, teks, atau animasi pendukung. _(`KRITIS`/`KURANG`/`HABIS`, `DODGE SIAP`/`BARU TERPAKAI`, `⊘`/`◇`/`◆`/`✓` pada quest row, `✓`/`—` pada toggle, `⚠`/`i` pada toast — masing-masing punya glyph dan teks, bukan hanya warna.)_
- [x] **M6.5** Implementasikan remapping kontrol dan simpan pengaturan terpisah dari save permainan. _(`atp:settings` versi 1 terpisah dari `atp:save:<slot>`; binding dimuat sebelum input dibuat, konflik ditolak dan seluruh binding jatuh ke default bila tersimpan bentrok.)_
- [x] **M6.6** Implementasikan opsi mengurangi screen shake dan pastikan efek tidak menutupi telegraph/posisi. _(Shake deterministik dari `screenShakeOffset`, hanya offset piksel `WorldView` sehingga HUD/panel/telegraph tidak bergeser; mode kurangi menyisakan 25% amplitudo, bukan nol.)_
- [x] **M6.7** Integrasikan audio manager; mulai playback setelah interaksi pengguna pertama dan sediakan volume musik/SFX. _(Satu `AudioManager` unlock oleh listener `pointerdown`/`keydown` sekali pakai, volume musik/SFX tersimpan di pengaturan; tanpa gesture tidak ada `AudioContext` dibuat.)_
- [x] **M6.8** Integrasikan target 3–4 track musik area dan SFX inti bersama kolaborator; dokumentasikan atribusi/lisensi. _(4 motif area guild/forest/demon/cave via `trackForArea` + 9 SFX, **sintetis di kode** sebagai placeholder sehingga tidak ada aset pihak ketiga; motif diganti satu-per-satu saat track komposisi tiba — lisensi/atribusi dicatat di `CREDITS.md`.)_
- [x] **M6.9** Validasi keterbacaan kontras, ikon, teks, pilihan dialog, dan indikator pada area manusia, iblis, dan gua. _(Rasio kontras dihitung dari luminance tiap token terhadap latar manusia/iblis/gua: teks 4.97–16.77, semua di atas ambang AA; detail di `docs/implement/M6-validation.md`.)_

**Selesai bila:** UI inti tersedia, opsi aksesibilitas berjalan, dan informasi gameplay penting tetap terbaca tanpa mengandalkan satu indra/warna.

## M7 — Save/load dan ketahanan data

- [x] **M7.1** Tetapkan skema Zod `SaveData` berversi dan tes data valid/tidak valid. _(`src/save/schema.ts`: `SaveData` berversi, strict object, parse melempar `SaveValidationError` dengan path titik (`bag.0.qty`), varian non-throwing untuk caller; tiap field tervalidasi sesuai isi save.)_
- [x] **M7.2** Implementasikan antarmuka `SaveRepository` dan penyimpanan lokal IndexedDB dengan fallback localStorage. _(`SaveRepository` satu pintu sesuai arsitektur; `LocalSaveRepository` tiga slot `atp:save:<slot>`; `KeyValueStore` pilih IndexedDB → localStorage → memori dan mencatat jenisnya. `atp:settings` tetap di luar namespace save.)_
- [x] **M7.3** Implementasikan tiga slot, daftar ringkasan, baca/tulis/hapus, dan event hasil simpan. _(`SaveService` memancarkan `save:written`/`save:deleted`/`save:failed`/`save:loaded`; panel S-09 Simpan/Muat menampilkan ringkasan slot (area, level, hari, durasi) dengan simpan/hapus per slot.)_
- [x] **M7.4** Implementasikan export/import JSON dengan validasi sebelum data diterapkan. _(`exportSaveText`/`parseSaveText` di `saveTransfer.ts`: impor divalidasi skema sebelum menyentuh slot, nama file memakai area/hari/waktu, tombol Ekspor/Impor per slot, slot tidak berubah bila berkas tidak valid.)_
- [x] **M7.5** Implementasikan migrasi versi, penolakan save versi lebih baru, dan jaminan save rusak tidak menimpa save lama. _(`migrations.ts`: tabel hop kosong karena belum ada versi 2 (jujur, bukan rekaan), save versi lebih baru ditolak `SaveVersionError`, read dan impor memakai rantai yang sama, write memvalidasi sebelum menulis.)_
- [x] **M7.6** Integrasikan autosave saat pindah area dan api unggun, serta save manual dari menu jeda. _(`AutosaveService` memicu `area:entered` dan istirahat api unggun, menggabungkan burst trigger menjadi satu write, slot aktif mengikuti simpan/muat manual; save manual dari menu jeda lewat panel S-09.)_
- [x] **M7.7** Pastikan state sementara (cooldown/status/serangan/AI) direset saat load sesuai arsitektur. _(`applySaveToState` menerapkan vitals/progression/posisi/equipment/bag/flags/journal/quest/jam lalu `resetTransient` membersihkan cooldown, status, serangan berjalan, dan buffered press; musuh dan objek respawn karena area dimuat ulang.)_
- [x] **M7.8** Uji alur game baru, lanjutkan, save/load lintas area, import/export, dan fallback storage. _(Suite `tests/scenes/saveFlow.test.ts` + `tests/save/*`: save → restore ke state hidup, autosave lintas area, round-trip ekspor/impor, storage yang melempar, slot korup tidak merusak daftar slot, slot di luar jangkauan.)_

**Selesai bila:** progres dapat disimpan dan dipulihkan secara lokal dengan validasi, slot, dan perlindungan terhadap data lama.

## M8 — Integrasi vertikal, performa, dan rilis itch.io

- [ ] **M8.1** Hubungkan boot → menu → game baru/lanjutkan → prolog → gua → save/load.
- [ ] **M8.2** Lengkapi konten lima area, tiga jenis musuh, satu boss mini, NPC, pickup, dialog, dan objective MVP sesuai PRD.
- [ ] **M8.3** Jalankan build produksi dengan path relatif dan uji embed HTML5/ZIP di itch.io.
- [ ] **M8.4** Ukur waktu muat awal (target desain <5 detik) dan ukuran aset awal (target desain <15 MB); catat kondisi pengujian.
- [ ] **M8.5** Profilkan target performa desain 60 FPS laptop menengah dan 30+ FPS perangkat low-end; optimalkan hanya bila pengukuran menunjukkan masalah.
- [ ] **M8.6** Verifikasi lazy loading/unloading area, culling, object pooling, dan tidak ada alokasi berlebihan pada jalur update panas.
- [ ] **M8.7** Jalankan seluruh test, typecheck, lint, dan build; perbaiki temuan sebelum rilis.
- [ ] **M8.8** Lakukan playtest keterbacaan combat, kontrol, UI, progres, dan aksesibilitas; catat isu dan validasi nilai awal.
- [ ] **M8.9** Periksa kredit/lisensi aset, paket rilis, halaman demo gratis, dan instruksi kontrol.

**Selesai bila:** build dapat dimainkan sebagai demo web desktop, alur vertikal selesai, pemeriksaan kualitas lulus, dan batasan/performa yang belum tercapai dicatat secara transparan.

## Hal yang tetap perlu keputusan/validasi

Milestone tidak mengunci keputusan yang ditandai belum final di `DESIGN.md`/`ARCHITECT.md`, termasuk palet bioma, font dan lisensi, ukuran sprite/frame final, tata letak HUD, warna/bentuk telegraph, pipeline ekspor aset, serta kriteria kontras praktis. Placeholder hanya untuk prototipe sampai keputusan tersebut diuji dan disepakati.
