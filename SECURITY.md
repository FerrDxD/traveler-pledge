# Security Policy

## Supported Versions

Hanya versi terbaru proyek yang menerima perbaikan keamanan.

| Version | Supported |
| ------- | --------- |
| 0.1.x (terbaru) | ✅ |
| < 0.1.0 | ❌ |

## Scope

A Traveler Pledge adalah game demo yang berjalan **penuh di browser**: tidak ada
backend, tidak ada akun pengguna, tidak ada server, dan tidak ada rahasia
(kredensial/API key/secret) di repo. Progres pemain disimpan lokal di browser
(IndexedDB dengan fallback localStorage), jadi dampak keamanan yang mungkin
antara lain:

- XSS/stored scripting lewat konten atau dialog yang dirender tanpa escaping
  (mis. teks catatan/jurnal, nama slot simpanan, data ekspor/impor JSON)
- Eksekusi kode dari save file atau aset yang dapat dimodifikasi pengguna
- Kebocoran data pemain bila aplikasi dik-host di domain bersama
- Ketergantungan rentan (PixiJS, Howler, Zod, Vite, dan lainnya)

Tidak termasuk scope policy ini: bug gameplay, balancing, permintaan aset,
atau crash tanpa dampak keamanan — gunakan GitHub Issues untuk hal tersebut.

## Melaporkan Kerentanan

Jangan gunakan GitHub Issues publik untuk laporan keamanan.

Kirim email ke **kaptengaming67@gmail.com** dengan subjek
`[security] <ringkasan>`, dan sertakan:

1. Deskripsi kerentanan dan dampaknya
2. Berkas/baris/commit terkait atau langkah reproduksi semirip mungkin
3. Browser, versi OS, dan cara menjalankan build (`dev`/`build`)
4. Saran mitigasi bila ada

## Proses Tanggap

- Konfirmasi penerimaan laporan: **≤ 5 hari kerja**
- Verifikasi + rencana perbaikan: setelah konfirmasi, target patch untuk versi
  yang didukung
- Disclosure terkoordinasi: rilis patch dulu, kredit untuk pelapor atas
  permintaan (bila mau disebut) setelah perbaikan tersedia
- Proyek ini **tidak memiliki program bug bounty**.

Jika kerentanan ada pada dependensi pihak ketiga, laporkan juga ke upstream
(PixiJS, Howler, Zod, Vite) dan update versi di repo ini.