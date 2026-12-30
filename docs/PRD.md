# PRD: A Traveler Pledge

*Product Requirements Document, draf 8 · 8 Desember 2026 · Stack utama: PixiJS*

## 1. Ringkasan

**Judul:** *A Traveler Pledge*

Game web single-player bergenre **action-adventure RPG** dengan tampilan **piksel 2D top-down**, terinspirasi dari *The Legend of Zelda* (eksplorasi, combat real-time, rahasia) dan *Stardew Valley* (suasana hangat, siklus waktu, kehidupan desa). Pemain menjelajahi dunia semi-terbuka yang terdiri dari beberapa area yang saling terhubung, menyelesaikan quest, bertarung, mengumpulkan item, dan berkembang lewat level serta perlengkapan.

Game berjalan langsung di browser (desktop dan mobile dengan kontrol sentuh virtual), tanpa instalasi, dengan penyimpanan progres di browser pada demo, lalu akun dan cloud save di rilis berikutnya.

### Tema dan Protagonis

**Latar:** fantasi klasik. Prolog di dunia manusia (di guild petualang dan sebuah hutan), lalu sebagian besar permainan berlangsung di dunia para iblis.

**Protagonis:** **Regara**, seorang remaja yang bermimpi menjadi petualang. Perjalanannya menjadi petualang sungguhan menjadi benang merah cerita sekaligus progres pemain (level, equipment, area baru).

**Konflik utama:** Prolog dimulai saat Regara datang ke guild untuk mendaftar dan mengambil misi pertamanya: berburu slime, sekaligus tutorial combat. Regara harus membuktikan diri sebagai petualang, tetapi saat berada di hutan, sebuah portal teleportasi terbuka tiba-tiba di dekatnya, menyedotnya, dan melemparkannya ke dunia para iblis. Mau tidak mau ia harus bertahan hidup dan mencari jalan keluar. Tujuan akhir permainan penuh: Regara pulang ke dunia manusia. Demo MVP berakhir saat Regara menemukan tempat aman (sebuah gua; di sana pemain bisa save dan beristirahat, lalu bebas menjelajah). Tidak ada antagonis utama di MVP. Tidak semua iblis adalah antagonis cerita, tetapi semuanya memusuhi manusia; iblis yang bersahabat (sekutu atau pedagang) tidak ada di MVP. Alur lengkap dibahas di dokumen GDD terpisah.

### Keputusan dan asumsi

Draf ini memuat keputusan pemilik proyek (tema, protagonis, combat, platform, rilis, TypeScript, online). Poin berikut berlaku dan masih bisa diubah:

- Single-player dan online: game dimuat dari web dan butuh koneksi internet. Demo MVP menyimpan progres di browser; akun dan cloud save (backend di VPS milik sendiri) menyusul di rilis berikutnya.
- Combat real-time ala Zelda dengan dash, dodge, dan parry (bukan turn-based); tanpa skill tree atau sihir di MVP. *(Scope baru: skill aktif Regara — lima jurus yang tumbuh dari kebiasaan seperti memakan daging mentah — adalah fitur MVP lanjutan, dengan satu slot aktif; angka awal tercatat di rencana implementasi di `C:\Users\Hype GLK\.opencode\plan\traveler-pledge-skill-aktif-regara.md`.)*
- Unsur Stardew hanya suasana di MVP (siklus siang-malam). Farming dan crafting masuk fase pasca-MVP.
- Pengembang tunggal (solo) dengan waktu paruh waktu.
- Aset visual dan audio dibuat sendiri bersama seorang kolaborator; aset gratis hanya dipakai sebagai placeholder prototipe.

## 2. Visi dan Tujuan

### Visi

Menciptakan dunia piksel kecil yang terasa hidup dan menyenangkan dijelajahi, di mana rasa ingin tahu pemain dihargai dengan rahasia, cerita, dan item menarik.

### Tujuan produk

1. Menghadirkan *vertical slice* yang bisa dimainkan 20-30 menit dan terasa utuh (jelajah, quest, combat, progres).
2. Membangun fondasi kode dan pipeline konten yang membuat penambahan area, quest, dan item murah (berbasis data, bukan hardcode).
3. Berjalan mulus 60 FPS di laptop menengah dan browser modern.
4. Bisa dirilis sebagai demo gratis di itch.io tanpa biaya server.

### Non-tujuan (untuk MVP)

- Multiplayer dan fitur sosial online. Akun dan cloud save tidak ada di demo MVP, tetapi dirancang untuk menyusul.
- Dunia tunggal raksasa tanpa batas area (streaming procedural).
- Cutscene sinematik kompleks.
- Monetisasi.

## 3. Target Pemain dan Platform

| Aspek | Keputusan |
| --- | --- |
| Target pemain | Penyuka game indie piksel, cozy dan adventure, usia remaja sampai dewasa |
| Sesi bermain | 10-30 menit per sesi, bisa disimpan kapan saja |
| Platform MVP | Browser desktop (Chrome, Firefox, Edge, Safari terbaru) dan browser mobile sentuh; game dimuat online dan butuh koneksi internet |
| Input MVP | Keyboard (WASD/panah + tombol serang (sekaligus parry) dan tombol dash/dodge) di desktop; overlay joystick dan tombol virtual (Serang, Dash, Interaksi, Tas, Jeda) di perangkat sentuh; gamepad opsional |
| Platform lanjutan | Penyempurnaan UI mobile lanjutan (mis. kustomisasi tata letak tombol sentuh) |
| Bahasa | Bahasa Indonesia dulu; struktur teks siap multi-bahasa |

## 4. Ruang Lingkup

### 4.1 MVP (Vertical Slice)

| Area | Isi MVP |
| --- | --- |
| Dunia | Prolog di dunia manusia (guild dan hutan), 2 area berbahaya di dunia iblis (salah satunya dungeon kecil dengan boss mini), dan tempat aman berupa gua di akhir demo (save dan istirahat); setelahnya pemain bebas menjelajah area yang sudah ada, tanpa area baru dan tanpa batas akhir (karena areanya terbatas, eksplorasi bebasnya tidak terlalu luas), total 5 peta |
| Karakter | Regara (karakter pemain) dengan 4 arah gerak dan animasi jalan, serang, dash, dodge, parry, diam |
| NPC | Prolog: NPC manusia di guild dan sekitarnya, termasuk pemberi misi pertama. Dunia iblis: tidak ada iblis sekutu atau pedagang; cerita disampaikan lewat monolog Regara, catatan, dan jurnal dari iblis tanpa nama |
| Combat | 1 senjata jarak dekat, dash, dodge, parry, 3 jenis musuh, 1 boss mini |
| Quest | Misi pertama dari guild (prolog): berburu slime, sekaligus tutorial combat. Di dunia iblis: 1 quest utama (bertahan hidup dan menemukan tempat aman, 3-4 tahap) + 2-3 tujuan sampingan dari penemuan dan jurnal, bukan dari NPC |
| Item | Equipment (senjata, armor sederhana; slot khusus); item tas: bahan makanan (daging aneh), makanan matang, item quest |
| Progres | Level, HP, stamina (untuk dash dan dodge), equipment, skill aktif (lima jurus, satu slot) |
| Waktu | Siklus siang-malam visual + jam dalam game (memengaruhi spawn monster) |
| Sistem | Dialog, inventori (3 slot), membakar daging menjadi makanan (di api unggun di gua), quest log, menu jeda, save/load, pengaturan audio |
| Audio | 3-4 musik latar, efek suara inti |

### 4.1.1 Skill aktif (lima jurus)

Skill aktif adalah lima jurus yang tumbuh dari kebiasaan (pemicu); satu slot aktif, skill yang tidak dipasang tetap terkumpul progresnya.

| ID | Nama | Pemicu | Angka awal |
| --- | --- | --- | --- |
| `skill_acid_gut` | Perut Iblis (Semburan Asam) | `raw_meat` (makan daging mentah) | 50 / 100 / 150 |
| `skill_iron_stand` | Tahan Banting (Tegakkan Badan) | `damage_taken` (menerima serangan) | 50 / 100 / 150 |
| `skill_echo_slash` | Gelombang Gema | `parry` (parry berhasil) | 50 / 100 / 150 |
| `skill_shadow_step` | Langkah Bayang (Blink) | `perfect_dodge` (dodge sempurna) | 50 / 100 / 150 |
| `skill_war_cry` | Pekik Penakluk | `kill` (mengalahkan musuh) | 50 / 100 / 150 |

Angka (ambang 50 / 100 / 150, cooldown, stamina, rumus level) tercatat sebagai nilai awal dan dapat disetel lewat data (`src/data/skills.json`); tidak ada klaim balance final tanpa playtest.

### 4.2 Pasca-MVP (Backlog)

- Farming, resep memasak lanjutan, dan crafting.
- Cuaca dan musim.
- Skill tree, sihir, senjata jarak jauh. *(Skill aktif lima jurus per kebiasaan tetap termasuk MVP; skill tree dan sihir tetap non-goal.)*
- Lebih banyak area, dungeon, boss.
- Hubungan/afinitas NPC.
- Penyempurnaan UI mobile lanjutan (mis. kustomisasi tata letak tombol sentuh).
- Mod/level editor internal.
- Akun pemain (login email + kata sandi) dan cloud save (backend di VPS milik sendiri); waktunya belum ditentukan.

## 5. Core Gameplay Loop

**Loop 5 menit:** jelajahi area → temukan musuh, rahasia, atau NPC → bertarung atau berinteraksi → dapat hadiah (XP, item, petunjuk) → istirahat di titik aman (checkpoint) atau lanjut ke tujuan berikutnya.

**Loop jangka panjang:** menerima quest → membuka area baru → pemain jadi lebih kuat → mengalahkan boss → membuka bagian cerita dan area berikutnya.

Prinsip desain:

- **Eksplorasi adalah hadiah.** Area opsional selalu menyimpan sesuatu (item, lore, jalan pintas).
- **Kontrol responsif.** Input harus terasa langsung dan adil, tanpa input lag.
- **Kemajuan terlihat.** Setiap sesi pendek sebaiknya menghasilkan sesuatu yang nyata.

## 6. Kebutuhan Fungsional

### 6.1 Pergerakan dan Kamera

- Gerak 4 arah (opsional 8 arah dengan normalisasi kecepatan diagonal).
- Kamera mengikuti pemain dengan *smoothing* dan dibatasi tepi peta.
- Resolusi internal rendah (mis. 320x180 atau 480x270) lalu di-*scale* dengan integer scaling dan `image-rendering: pixelated` agar piksel tetap tajam.
- Pemain bisa bergerak di tile non-blocking; objek solid memblokir.

### 6.2 Dunia dan Peta

- Peta dibuat dengan **Tiled** (format JSON/TMJ), memiliki layer: ground, decoration, collision, above-player (objek yang menutupi pemain), objects (spawn, trigger, NPC, pintu).
- **Transisi area:** pintu/tepi peta memindahkan pemain ke peta lain dengan efek fade dan posisi spawn yang ditentukan.
- Dunia terasa "open" karena area saling terhubung dan sebagian dapat dicapai dalam urutan bebas (dipandu level musuh dan gerbang opsional, bukan jalur linear paksa).
- Peta dan aset dimuat per area dari server (lazy loading) dengan layar loading, lalu dibongkar saat ditinggalkan untuk menjaga memori.

### 6.3 Combat

- Serangan jarak dekat dengan arah menghadap, hitbox sementara, *cooldown*, dan *knockback*. Regara belum bisa menyerang (tombol serang nonaktif) sebelum menerima pedang pinjaman guild dari misi pertama Master Guild. Tiap pedang punya suara tebasan dan warna efek tebasan sendiri: suara tebasan yang sudah ada menjadi default pedang pinjaman guild, Pedang Besi dan Pedang Penjaga memakai suara khusus.
- Dash, dodge, dan parry wajib ada di MVP. Dash dan dodge memakai satu tombol, sedangkan parry memakai tombol serang yang sama dengan serangan biasa. Menekan tombol menghasilkan dash: gerak cepat beberapa langkah dengan cooldown dan biaya stamina. Jika ditekan tepat di jendela waktu sebelum serangan mengenai tubuh, dash menjadi dodge: Regara menghindar tanpa damage, dan semua musuh yang sedang bertarung dengan Regara (yang sedang mengejarnya, bukan satu peta penuh) bergerak 80% lebih lambat selama 2 detik. Efek slow tidak bisa ditumpuk, dan dodge sempurna punya cooldown 15 detik agar pemain tidak terlalu bergantung padanya (selama cooldown, tombol tetap menghasilkan dash biasa meski kondisi dodge sempurna terpenuhi). Parry: menekan tombol serang tepat di jendela waktu sebelum serangan musuh mengenai tubuh menghasilkan parry, dan musuh yang serangannya kena parry terkena knockback serta menerima damage riposte (damage normal + 30% bonus; parry bukan cuma bertahan, juga menyerang). Jendela parry sempit dan menantang (nilai awal sekitar 100-150 ms, dituning saat playtest).
- Sistem damage: `damage = max(1, attack - defense)` dengan variasi kecil; critical opsional.
- Musuh: state machine sederhana (idle → patrol → chase → attack → stun/dead).
- Boss mini (Penjaga Reruntuhan) dengan 5 pola serangan dan indikator telegraf: tebasan depan, hantaman berat, terjangan jarak jauh, gelombang lingkaran di sekitar boss, dan letusan area di posisi Regara. Tiap pola memakai bentuk dan warna telegraf yang berbeda, lalu kotak aktif singkat sebelum boss boleh menyerang lagi. Semua serangan musuh punya aba-aba yang jelas agar adil untuk di-dodge dan di-parry. Boss menjatuhkan pedang unik (ATK +18, pasif lifesteal 20% damage menjadi HP, maksimal 4 HP per detik). Setiap serangan boss membawa efek lumpuh (paralyze): pukulan berat selalu melumpuhkan, serangan cepat 50%; saat lumpuh Regara tidak bisa bergerak maupun menyerang selama 1,2 detik (efek teratasi dengan dodge/parry tepat, karena lumpuh hanya berlaku saat pukulan mengenai). Sebelum gerbang arena dibuka, boss diam di tengah dan baru bergerak setelah gerbang terbuka dan Regara masuk ke arena. Gerbang ruang boss menutup saat bos aktif dan Regara sudah berada di arena, lalu terbuka lagi saat bos dikalahkan. Setelah boss dikalahkan, cutscene kemenangan singkat berjalan (kilat layar, judul kemenangan, lalu dialog penutup) sebelum pemain kembali memegang kendali. Di bawah 30% HP, boss masuk fase enraged: urutan 5 serangan yang tadinya linear (1-2-3-4-5) menjadi acak, kecepatan serangan naik 3x, dan jeda antarserangan menjadi 250 ms.
- Umpan balik: *hit flash*, *screen shake* ringan, angka damage, SFX. Saat lifesteal memulihkan HP, muncul angka `+N HP` hijau, cincin kecil, dan kilau plus di sekitar Regara.

### 6.4 Stat, Level, dan Equipment

- Stat: HP, Stamina (dipakai dash dan dodge), Attack, Defense, Speed.
- XP dari mengalahkan musuh dan menyelesaikan quest; kurva level dalam data.
- Slot equipment khusus untuk senjata dan armor. Equipment bukan item tas, jadi tidak memakai 3 slot tas.
- Stat akhir = stat dasar + level + bonus equipment.
- Senjata bisa punya pasif, misalnya lifesteal dari Pedang Penjaga: setiap damage yang ditimbulkan memulihkan sebagian kecil HP (minimal 1 HP), dengan batas total heal per detik agar tidak mengalahkan tekanan musuh.

### 6.5 Inventori dan Item

- Inventori kecil dengan *stack* untuk item yang bisa ditumpuk. Tas Regara kecil: hanya 3 slot, dan satu jenis item bisa ditumpuk hingga 12 (satu lusin). Jika tas penuh, tidak terjadi apa-apa selain pemain tidak bisa menyimpan item baru.
- Aksi: pakai, equip, buang, lihat detail.
- Definisi item di data (`items.json`), instance di state.
- Tidak ada pedagang di dunia iblis (tidak ada iblis sekutu); item didapat dari drop musuh dan dipungut dari dunia (material, peti, temuan), dalam jumlah terbatas oleh ukuran tas. Guild di prolog juga tidak punya pedagang atau fasilitas (toko, penyimpanan).

* **Makanan:** material di MVP dipakai sebagai bahan makanan. Musuh iblis menjatuhkan “daging aneh” (daging iblis); daging ini bisa dibakar di api unggun dan menjadi makanan layak makan yang memulihkan HP. Api unggun hanya bisa dibuat di tempat aman (gua), sehingga daging hanya bisa dimasak di gua. Daging mentah juga bisa dimakan, tetapi memberi debuff keracunan. Tidak ada sistem lapar; makanan hanya untuk pemulihan. Daging aneh adalah satu-satunya bahan makanan di MVP, dan nilai pemulihan serta efek keracunan dituning saat playtest.

### 6.6 Quest

- Quest bertipe: *talk*, *kill*, *collect*, *reach location*, *deliver*.
- Status: belum tersedia, tersedia, aktif, selesai, gagal (opsional).
- Quest log menampilkan tujuan aktif dan petunjuk lokasi sederhana.
- Syarat dan hadiah quest murni berbasis data.
- Event bus memberi tahu sistem quest saat musuh mati, item diambil, atau dialog selesai.

### 6.7 Dialog dan NPC

- Kotak dialog dengan efek mengetik, nama pembicara, potret opsional, dan pilihan jawaban.
- Dialog bercabang berbasis data dengan kondisi (flag quest, item yang dimiliki, waktu).
- Di prolog ada NPC manusia di guild dengan dialog. Di dunia iblis tidak ada NPC bersahabat; dialog dipakai untuk monolog Regara, catatan, dan jurnal dari iblis tanpa nama. Catatan dan jurnal baru bisa dikumpulkan setelah Regara menemukan gua; ada 4 catatan dan jurnal di MVP, tersebar di area dunia iblis, dengan satu di gua yang menjadi pemicu agar pemain mau mengumpulkan yang lain. Isi catatan belum ditentukan.

**Rencana isi catatan dan jurnal (usulan, bisa diubah).** Keempatnya ditulis oleh satu iblis pengintai tanpa nama, dengan nada dingin dan bermusuhan terhadap manusia. Tidak ada tokoh bernama atau antagonis yang disebut, agar tetap sesuai lingkup MVP. Urutan baca yang disarankan mengikuti nomor, tetapi pemain bisa menemukannya dalam urutan bebas.

| No | Lokasi | Tema | Fungsi |
| --- | --- | --- | --- |
| 1 | Gua (tempat aman) | Iblis menjauhi gua ini karena hawa atau segel tua yang menolak mereka | Menjelaskan mengapa gua aman, dan memicu pemain mengumpulkan yang lain |
| 2 | Area dunia iblis 1 | Celah teleportasi muncul tak terduga; manusia yang tersedot jarang bertahan, tetapi celahnya bisa menutup dan terbuka di tempat lain | Mengisyaratkan bahwa ada jalan pulang |
| 3 | Area dunia iblis 2 | Kebiasaan monster dan dagingnya: mentah meracuni, dibakar menjadi jinak | Memperkuat sistem makanan dan debuff keracunan |
| 4 | Dungeon kecil | Halaman terakhir jurnal: tulisan terputus, penulis menunggu perintah dari atas yang tak kunjung datang | Memberi kesan dunia yang lebih besar tanpa memperkenalkan antagonis |

### 6.8 Waktu dan Atmosfer

- Jam dalam game berjalan (mis. 1 menit nyata = 10 menit game).
- Overlay warna siang, sore, malam; lampu dan efek cahaya sederhana pada malam hari.
- Siang dan malam memengaruhi suasana serta perilaku dan spawn monster (usulan).

### 6.9 Save/Load

- Save otomatis di titik tertentu (ganti area, istirahat) dan save manual.
- 3 slot save; data berisi versi, posisi, stat, inventori, flag quest, waktu, dan status dunia (peti yang sudah dibuka, musuh boss yang sudah dikalahkan).
- Penyimpanan di **IndexedDB** (atau localStorage untuk MVP), dengan **versi skema** agar migrasi save aman.
- Opsi ekspor/impor save sebagai file JSON. Di demo MVP save tersimpan di browser pemain. Setelah itu akan ada akun dan cloud save di VPS, jadi format save (berversi, JSON murni) dirancang agar siap disinkronkan.

### 6.10 UI dan Menu

- HUD: bar HP/stamina, indikator cooldown dodge, jam, tampilan 3 slot tas, dan indikator pasif lifesteal saat senjata yang dipakai memilikinya (mis. `♥ LIFESTEAL 20% · 4/dtk`, berkilau saat heal terjadi).
- Menu jeda: lanjut, inventori, quest log, peta mini (opsional), pengaturan, keluar ke menu.
- Menu utama: game baru, lanjutkan, pengaturan.
- Pengaturan: volume musik/SFX, pemetaan tombol, fullscreen.
- Kontrol sentuh di perangkat sentuh: overlay tetap berisi joystick gerak 8 arah dan tombol Serang, Dash, Interaksi, Item 1–3, Tas, Jeda. Overlay tampil otomatis hanya di perangkat mobile (pointer utama kasar: hp/tablet) dan tidak tampil di desktop, termasuk desktop dengan layar sentuh — tidak ada lagi pop-up setelah sentuhan pertama di desktop.
- Tombol sentuh memakai aksi yang sama dengan keyboard: joystick untuk gerak dan navigasi menu/dialog, Interaksi untuk konfirmasi/lanjut dialog, Item 1–3 untuk memakai item tas slot 1–3 (sama dengan tombol angka 1–3), Tas untuk membuka/menutup tas (termasuk dari panel jeda), Jeda untuk membuka/menutup panel jeda atau kembali dari submenu. Tombol Item 1–3 menampilkan jumlah item di slotnya dan diredupkan saat slot kosong, sehingga isi tas terlihat tanpa membukanya.
- Di perangkat mobile, baris "Petakan Ulang Tombol" di Pengaturan disembunyikan karena remap membutuhkan tombol keyboard di desktop tetap tampil.

### 6.11 Audio

- Musik latar per area, SFX untuk aksi, UI, dan combat.
- Perlu interaksi pengguna pertama sebelum audio berjalan (kebijakan autoplay browser).

## 7. Kebutuhan Non-Fungsional

| Kategori | Target |
| --- | --- |
| Performa | 60 FPS di laptop menengah; 30+ FPS di perangkat low-end |
| Waktu muat awal | Di bawah 5 detik pada koneksi umum; ukuran awal di bawah 15 MB |
| Memori | Tidak bocor saat berpindah area berulang |
| Stabilitas | Save tidak korup; ada validasi dan fallback; pesan jelas bila koneksi putus saat memuat aset |
| Kompatibilitas | Browser modern (2 versi terakhir) |
| Aksesibilitas | Remap tombol, ukuran teks terbaca, opsi kurangi guncangan layar |
| Keamanan | Demo MVP tanpa backend; sanitasi data save yang diimpor. Backend akun di VPS (rilis berikutnya, login email + kata sandi) perlu autentikasi aman (kata sandi di-hash, pembatasan percobaan login), validasi di sisi server, dan pengaturan CORS karena game berjalan di embed itch.io |

## 8. Tech Stack

| Lapisan | Pilihan | Alasan |
| --- | --- | --- |
| Renderer | **PixiJS** (versi stabil terbaru) | Pilihan pengguna; rendering 2D cepat berbasis WebGL/WebGPU |
| Bahasa | **TypeScript** | Sudah diputuskan. Tipe untuk data item/quest/save mengurangi bug, dan kamu sudah paham JS dan OOP sehingga transisinya ringan |
| Build tool | **Vite** | Dev server cepat, HMR, build statis sederhana |
| Tilemap | **Tiled** + loader kustom atau `@pixi/tilemap` | Tiled adalah standar editor peta; pastikan versi plugin kompatibel dengan versi PixiJS |
| Audio | **Howler.js** | Manajemen audio lintas browser yang andal |
| Pathfinding | **EasyStar.js** (atau A\* sendiri) | Ringan untuk grid |
| Input | Modul input kustom (keyboard + gamepad API + overlay sentuh DOM) | Kontrol penuh dan mudah di-remap |
| Collision | AABB kustom berbasis grid | Cukup untuk top-down tile-based, tanpa library fisika berat |
| State dan Save | Objek state kustom + IndexedDB (mis. `idb-keyval`) | Sederhana dan cukup |
| Testing | Vitest untuk logika murni (stat, quest, save) | Logika game dipisah dari rendering sehingga mudah diuji |
| Hosting | itch.io (build HTML5 diunggah sebagai ZIP) | Demo gratis tanpa server sendiri; pemain butuh koneksi internet untuk memuat game. Backend akun dan cloud save (rilis berikutnya) berjalan di VPS sendiri |
| Aset | Aseprite (atau Piskel/LibreSprite) untuk piksel; Tiled untuk peta | Aset dibuat sendiri dan oleh kolaborator |

**Catatan:** PixiJS adalah *renderer*, bukan *game engine*. Artinya kamu perlu membangun sendiri scene management, input, collision, UI, dan sistem game. Itu fleksibel dan bagus untuk belajar, tetapi menambah pekerjaan dibanding engine penuh. Rencana arsitektur di bawah dirancang untuk menanganinya.

## 9. Arsitektur

### 9.1 Prinsip

- **Pisahkan logika dari tampilan.** Sistem (combat, quest, inventori) tidak boleh bergantung pada objek PixiJS; render hanya membaca state.
- **Berbasis data.** Item, musuh, quest, dialog, dan peta didefinisikan di JSON.
- **Komunikasi longgar lewat event bus** antar sistem.
- **Fixed timestep** untuk logika (mis. 60 update/detik) dan render terpisah, agar perilaku konsisten di berbagai refresh rate.

### 9.2 Struktur Folder (usulan)

```
/src
  /core        # Game, Loop, SceneManager, EventBus, Input, Assets, Time
  /scenes      # BootScene, MenuScene, WorldScene, BattleUI, PauseScene
  /entities    # Entity, Player, NPC, Enemy, Projectile, Pickup
  /components  # Transform, Sprite, Collider, Health, AI, Inventory (opsional ECS-lite)
  /systems     # MovementSystem, CollisionSystem, CombatSystem, QuestSystem, DialogSystem, SaveSystem
  /world       # MapLoader, TileLayerRenderer, AreaManager, TriggerZone
  /ui          # HUD, DialogBox, InventoryPanel, QuestLog, Menu
  /data        # items.json, enemies.json, quests.json, dialogs/*.json, maps/*.tmj
  /utils       # math, rng, helpers
/public/assets # sprite, tileset, audio
```

### 9.3 Pola Utama

- **Scene Manager:** tumpukan scene (World di bawah, Pause/Dialog di atas).
- **Entity + Component** ringan (OOP dengan komposisi) agar tidak ada hierarki pewarisan yang terlalu dalam.
- **State machine** untuk pemain, musuh, dan NPC.
- **Event Bus** (`enemy:killed`, `item:picked`, `dialog:ended`, `area:entered`).
- **Service/Registry** untuk akses ke Assets, Audio, Save, dan Data definisi.
- **Object pooling** untuk efek, proyektil, dan angka damage.

### 9.4 Contoh Struktur Data

**Item**

```json
{
  "id": "sword_iron",
  "name": "Pedang Besi",
  "type": "weapon",
  "stackable": false,
  "stats": { "attack": 6 },
  "price": 120,
  "icon": "icons/sword_iron.png"
}
```

**Quest**

```json
{
  "id": "q_001_lost_cat",
  "title": "Kucing yang Hilang",
  "giver": "npc_mira",
  "objectives": [
    { "type": "reach", "target": "area_forest_clearing" },
    { "type": "talk", "target": "npc_mira" }
  ],
  "rewards": { "xp": 50, "gold": 30, "items": ["potion_small"] }
}
```

**Save (ringkas)**

```json
{
  "version": 1,
  "player": { "area": "village", "x": 320, "y": 192, "hp": 80, "level": 3 },
  "inventory": [{ "id": "potion_small", "qty": 3 }],
  "flags": { "q_001_lost_cat": "active" },
  "world": { "openedChests": ["chest_village_02"] },
  "time": { "day": 2, "minute": 540 }
}
```

## 10. Arah Seni dan Audio

- **Gaya:** piksel 16x16 per tile (opsional 32x32 untuk detail), palet terbatas (mis. 16-32 warna) untuk konsistensi.
- **Karakter:** sprite 16x24 atau 16x32, animasi 4 arah (jalan 4 frame, serang 3-4 frame).
- **Suasana:** hutan dunia manusia hangat dan berwarna di prolog; dunia iblis lebih gelap dan kontras, dengan area aman yang tetap terasa lega.
- **UI:** font piksel yang terbaca, panel sederhana, ikon konsisten.
- **Audio:** musik loop berkarakter (chiptune atau akustik ringan); SFX pendek dan jelas. Musik dan SFX dikerjakan oleh kolaborator.
- **Sumber aset awal:** dibuat sendiri dan oleh seorang kolaborator (piksel dan audio). Aset gratis hanya sebagai placeholder prototipe, dengan atribusi di berkas CREDITS bila dipakai.

## 11. Roadmap dan Milestone

Estimasi untuk pengembang tunggal paruh waktu. Sesuaikan dengan waktu luangmu.

| Fase | Fokus | Hasil yang bisa dicek | Estimasi |
| --- | --- | --- | --- |
| 0 | Setup dan prototipe | Vite + PixiJS jalan; karakter bergerak di satu tilemap dengan collision; kamera mengikuti | 1-2 minggu |
| 1 | Fondasi dunia | Loader Tiled, banyak layer, transisi antar peta, loop dan input rapi | 2 minggu |
| 2 | Interaksi | Dialog dan monolog, trigger, catatan dan peninggalan, item di dunia, pickup | 2 minggu |
| 3 | Combat | Serangan, dash, dodge, parry, musuh dengan AI, damage, knockback, HP, kematian dan respawn | 3 minggu |
| 4 | Progres | Stat, level, inventori, equipment, makanan (bakar daging) | 2-3 minggu |
| 5 | Quest | Sistem quest berbasis data, quest log, 1 utama + 3 sampingan | 2-3 minggu |
| 6 | Waktu, save, UI | Siklus siang-malam, save/load, menu, pengaturan | 2 minggu |
| 7 | Konten dan boss | Dungeon, boss mini, musik dan SFX, penyeimbangan | 3-4 minggu |
| 8 | Poles dan rilis | Perbaikan bug, performa, playtest, build, publikasi demo | 2 minggu |

Total kasar: **sekitar 6-8 bulan** untuk MVP paruh waktu, sudah termasuk pembuatan aset bersama kolaborator. Setiap akhir fase sebaiknya menghasilkan versi yang bisa dimainkan.

## 12. Metrik Keberhasilan

- Pemain baru bisa menyelesaikan quest pertama tanpa instruksi tertulis.
- Rata-rata sesi playtest di atas 15 menit pada 5 penguji.
- Tidak ada bug penghalang (*blocker*) atau save korup pada build rilis demo.
- 60 FPS stabil di perangkat target.
- Penambahan satu quest atau item baru cukup dengan mengedit JSON, tanpa mengubah kode.

## 13. Risiko dan Mitigasi

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Lingkup membengkak (*scope creep*) | Proyek mandek | Kunci scope MVP; ide baru masuk backlog, bukan ke sprint berjalan |
| Membangun semua sistem dari nol | Waktu habis di infrastruktur | Pakai library untuk audio, pathfinding, tilemap; bangun sistem inti secara minimal dulu |
| Pembuatan aset (piksel dan audio) oleh tim kecil memakan waktu | Jadwal molor, kualitas tidak konsisten | Kunci palet dan gaya sejak awal, mulai dari placeholder sederhana, batasi jumlah aset MVP |
| Performa tilemap besar | FPS turun | Render per chunk/culling, gabungkan layer statis, *object pooling* |
| Save rusak setelah update | Kehilangan progres | Versi skema save dan fungsi migrasi sejak awal |
| Autoplay audio diblokir browser | Tidak ada suara | Mulai audio setelah klik/tombol pertama di menu |
| Kebingungan lisensi aset | Masalah hukum | Catat sumber dan lisensi tiap aset di CREDITS |
| Kehabisan motivasi | Berhenti di tengah | Milestone kecil yang bisa dimainkan, bagikan demo dini |

## 14. Pertanyaan Terbuka

1. Tidak ada pertanyaan terbuka yang menghalangi MVP. Keputusan dari pemilik proyek sudah lengkap untuk memulai Fase 0.
2. Nilai yang dituning saat playtest: jendela dash/dodge dan parry, kekuatan slow dodge, jumlah pemulihan makanan, kekuatan dan durasi keracunan, serta HP boss, damage serangan boss, peluang dan durasi efek lumpuh.
3. Teks lengkap 4 catatan dan jurnal ditulis pada fase konten, mengikuti rencana tema di bagian dialog.
4. Di luar PRD ini (PRD terpisah): antagonis utama, iblis bersahabat, serta akun dan cloud save.

## 15. Langkah Berikutnya

1. Sepakati pipeline aset dengan kolaborator: ukuran sprite, palet, format ekspor, dan konvensi nama berkas.
2. Siapkan repositori: Vite + TypeScript + PixiJS, struktur folder di atas.
3. Kerjakan Fase 0: Regara bergerak di satu peta Tiled dengan collision.
4. Uji sejak awal bahwa build HTML5 berjalan dan save berfungsi di embed itch.io.
5. Susun dokumen turunan sesuai kebutuhan: ARCHITECT.md (arsitektur rinci), DESIGN.md (arah visual dan UI), dan GDD (cerita, karakter, dunia).
