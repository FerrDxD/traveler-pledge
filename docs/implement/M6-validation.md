# Validasi M6 — Logika Domain & Simpanan

Tanggal: 17 Desember 2026

## Pemeriksaan otomatis

- `bun run typecheck` — lulus (TypeScript strict, tanpa error).
- `bun run test` — 12 berkas tes, 97 tes lulus: damage (`max(1, atk - def)` + variasi),
  status (slow/poison), evaluasi dash/perfect dodge/parry (`CombatActions`), tas 3 slot
  (tumpukan maks 12), equipment, quest, jurnal (gerbang `cave_found`), flag,
  skema konten & integritas referensi, skema simpanan & migrasi, pengaturan, jam, HUD model.
- `bun run build` — bundel Vite produksi berhasil.

## Catatan

- Validasi simpanan dilakukan sebelum menulis; pembacaan tidak memperbaiki data rusak diam-diam
  (melempar `SaveValidationError`/`SaveVersionError`).
- Fallback penyimpanan: IndexedDB → localStorage → memori (diuji di browser: backend IndexedDB aktif).
