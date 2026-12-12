# Changelog

## v3.0.0 — rilis main, 11 Desember 2026

Rilis pertama dari garis staging yang di-merge ke `main` via PR #11
(commit merge `1b8ddca4528b33e389b8de884e6d3238c71bec31`, "Merge staging
line ke main — v3.0.0"). Label v1.0.0 di `main` sebelumnya DISUPERSEDE;
penomoran lanjut dari stable v2.9.14 (lini 2.10.xx dilewati, langsung
v3.0.0 atas keputusan owner). Staging live saat merge:
`cbbd392f6d0d4ce601a4b67fb7aa2df66d34d495`.

### Isi rilis

- **Branding indoor + bus 3D + pricelist v4** (branch
  `codex-it.transjogja-mapping-branding-indoor-v1`): pemetaan tarif
  interior, rekap bus live per slot, dialog booking branding dengan bus 3D
  (CSS 3D + canvas 2D), dan pricelist v4 (16 outdoor v3 verbatim + 20
  indoor, dipublish ke staging 10 Des 2026). Commit `e1609db`,
  `e84c2c9`.
- **Branding Aplikasi** (branch `codex-it.transjogja-branding-app-v1`):
  simulasi iklan aplikasi (Home Slide + Pop Up), termin PKS, dan tabel
  `branding_app_prices`. Commit `53f8ec8b`.
- **Dashboard operasional** (branch
  `codex-it.transjogja-dashboard-operasional-v1`): kalender operasional
  FullCalendar, grafik pendapatan (echarts), dan gambar TTD
  (signature_pad); kartu "Tren Aktivitas Modul" dan grafik pendapatan
  kemudian dihapus atas keputusan owner, kalender menggantikan posisi
  Tren. Commit `d794423`, `44c07b48`, `a945ca57`.
- **Permission/role + popup penolakan** (branch
  `codex/it.transjogja/permission-role-popup` lalu
  `codex/andhikafbry/permission-role-popup`): backfill superadmin dinamis
  + trigger auto-grant izin baru (migration 0017), pengaman drift
  `module_registry` (`module_state_history` + halaman `/admin/modules`),
  grant default custom 4 izin baca (migration 0018), dan semua penolakan
  403/428/401 menjadi popup/modal dengan isian form tetap utuh.
  Commit `8f42e392`, `7dc9aa47`, `cbbd392`.
- **Versi footer v3.0.0**: satu sumber kebenaran versi
  (`web/lib/version.ts` → `APP_VERSION`), field `version` di
  `package.json` root disamakan ke `3.0.0`, footer membaca konstanta
  (sebelumnya hardcode `v.2.9.13`).

### Catatan — ikut apa adanya, belum disahkan owner

- Tarif denda branding buatan Codex — outdoor 1%, indoor 0,5%, aplikasi
  1% per hari, mengalir ke pendapatan + klaim — **belum disahkan owner**.
  Putuskan sebelum dipakai sebagai dasar penagihan.
- `POST /pricing/app` dapat mengubah harga tanpa versi/audit (melanggar
  aturan pricing append-only) — **nasibnya belum diputuskan**.
- Empat izin orphan di staging (`platform.audit.view`,
  `platform.modules.manage`, `platform.settings.manage`,
  `workspace.view`) dibiarkan apa adanya; keputusan seed vs hapus masih
  menunggu owner.

## v1.0.0 — kandidat integrasi, 9 Desember 2026

Riwayat berikut adalah commit nyata yang sudah dipush pada branch modul. Tidak menyatakan merge ke main, tag rilis, atau audit menyeluruh selesai. Tanggal memakai UTC; waktu Jakarta adalah UTC+7.

### 1. build/bus

- SHA: `2341114c59066bbe7d2ad4b4293fe32bc35e7fcb`.
- Tanggal commit UTC: 2026-12-08T12:24:28Z.
- Perubahan: master Bus dan navigasi stable.
- Daftar 48 file berubah: [MODULE-FILES.json](docs/MODULE-FILES.json).

### 2. build/pricing

- SHA: `12004181f7dcbc32475a5710af6245d09f145636`.
- Tanggal commit UTC: 2026-12-08T18:57:34Z.
- Perubahan: versi tarif dan quote numeric.
- Daftar 20 file berubah: [MODULE-FILES.json](docs/MODULE-FILES.json).

### 3. build/booking

- SHA: `2e46976f62500b1cb74ad09b0f8f1955be6540be`.
- Tanggal commit UTC: 2026-12-09T00:58:13Z.
- Perubahan: Booking, workflow branding, berkas dan rekap.
- Daftar 73 file berubah: [MODULE-FILES.json](docs/MODULE-FILES.json).

### 4. build/spm

- SHA: `f1c7963902238df58ccfaf41ffd123e4da25f939`.
- Tanggal commit UTC: 2026-12-09T01:16:34Z.
- Perubahan: SPM, pemetaan operator dan penetapan denda.
- Daftar 28 file berubah: [MODULE-FILES.json](docs/MODULE-FILES.json).

### 5. build/nota

- SHA: `bd869fef7f1339abb67e591e66fbdedfbb251a43`.
- Tanggal commit UTC: 2026-12-09T01:23:18Z.
- Perubahan: Nota Dinas, tanda tangan, nomor terserialisasi dan PDF FINAL.
- Daftar 14 file berubah: [MODULE-FILES.json](docs/MODULE-FILES.json).

### 6. build/klaim

- SHA: `0080bfbca2f6553c125b156b384fafaa045ddc21`.
- Tanggal commit UTC: 2026-12-09T06:12:18Z.
- Perubahan: Klaim subsidi, versi verifikasi dan pemisahan pelaku.
- Daftar 33 file berubah: [MODULE-FILES.json](docs/MODULE-FILES.json).

### 7. build/auth

- SHA: `d3a088b0b853fe8760745999fc28fdab80c99f67`.
- Tanggal commit UTC: 2026-12-09T11:22:44Z.
- Perubahan: Auth native, administrasi izin dan delapan halaman platform.
- Daftar 80 file berubah: [MODULE-FILES.json](docs/MODULE-FILES.json).

### Dokumentasi rilis

Branch docs/v1-release berbasis main `977549f8e6310a2a5237555319e216079a467644`: README, aturan agen, arsitektur, setup, deployment, pengujian, inventaris, panduan integrasi dan screenshot aplikasi nyata. Tidak membawa kode modul. SHA dokumentasi dilaporkan setelah push; tidak direkayasa di dalam commit itu sendiri.
