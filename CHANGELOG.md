# Changelog

## v3.0.0 finalisasi — UX Next V2, Ringkasan Operasional, Tema Klasik/UX 2, 16 Desember 2026

Finalisasi v3.0.0 (versi tetap `3.0.0`, satu sumber kebenaran
`APP_VERSION`) menggabungkan tiga pekerjaan yang diaudit Muse dan
live di staging (release `dbb64d79-tema`, rollback
`1137d4c1-opsfix1`), menunggu merge PR #20 atas gas owner sesudah
CI hijau. Produksi gerbang persetujuan terpisah.

- **UX Next V2** (Codex A, branch `ux-next-v2` `9a9c52a8`): perombakan
  tampilan menyeluruh — navigasi, kartu, dashboard, font Urbanist
  self-hosted (OFL). Audit independen Muse: 45 file web/tes saja,
  suite 123/123, responsive 222/222, popup 41/41, nol P0/P1.
- **Ringkasan Operasional** (Codex B `1137d4c1` + perbaikan parser
  Muse `262c71e5`, branch `codex/it.transjogja/operasional-ringkas`):
  modul baru grup RINGKASAN OPERASIONAL (Operasional Bus; Transaksi &
  Penumpang berlabel Beta) menarik data dari Google Sheet native
  ringkasan operasional via tombol Refresh (service account
  read-only). Enam metrik bus (Load Factor, Ritase, Headway,
  Kecepatan Rata-rata, RTT, Km Tempuh) + penumpang per trayek,
  tampilan per bulan; transaksi per tipe pembayaran saja — nominal
  Pendapatan tidak diambil/disimpan. Migration `0020_operasional`,
  izin `operasional.view`/`operasional.refresh`. Refresh pertama di
  staging: 1.769 baris masuk.
- **Tema Klasik vs UX 2** (Codex A, branch
  `codex/andhikafbry/tema-klasik-ux2` `dbb64d79`): pilihan tema di
  Pengaturan per akun (Klasik = tampilan main, UX 2 default),
  pratinjau langsung, terang/gelap/sistem di kedua tema, navigasi
  dan daftar mengikuti gaya aktif. Migration `0021_staff_theme`
  (kolom `ui_theme` jsonb, empat kombinasi sah), endpoint
  `preferences/appearance` akun sendiri + audit log. Audit Muse:
  diff tepat 29 file sesuai laporan, tanpa dependensi baru,
  typecheck + build api/web lolos.
- **CI**: workflow cek-saja (PR/push `main`, tanpa secrets,
  tanpa auto-deploy) menjadi gerbang merge; branch protection
  `main` belum enforced di paket gratis, penegakan oleh Muse
  merge hanya saat CI hijau.

## v3.0.0 final — penyelesaian rilis, 14 Desember 2026

Penyelesaian v3.0.0 di `main` (HEAD `be7c3237668533926536b88584cf586e9478a3ac`).
Tiga branch terakhir diaudit Muse, di-deploy ke staging, dites owner,
lalu di-merge; branch yang sudah merge dihapus. Sisa branch repo:
`main` dan draft `codex-it.transjogja-sync-erp-v1` (panel + kontrak
Sync ERP, menunggu jawaban vendor/IT ERP). Staging menjalankan pohon
yang sama dengan `main` (footer `v.3.0.0`, data utuh 130 bus / 231
booking / 846 temuan SPM / 18 klaim / 15 staf). Versi tetap `3.0.0`
(satu sumber kebenaran `APP_VERSION`); entri ini menutup rilis, bukan
menaikkannya.

### Isi penyelesaian

- **Akses laporan + simpan Nota** (PR #15, branch
  `codex/andhikafbry/report-access-tabs` `bc30c5a1`): `apiRequest`
  meneruskan Origin browser asli (perbaikan simpan Nota di staging yang
  sebelumnya 403), pesan penolakan akses spesifik per sebab, halaman
  Manajemen Akses + Status Modul digabung bertab (`AccessTabs`), Status
  Modul superadmin-only, gerbang halaman klaim per izin halaman itu
  sendiri. Audit: 18 file, tanpa migration/dependensi baru, suite
  119/119, popup browser 39/39.
- **Penomoran Nota per tanggal + Daftar Trayek** (PR #16, branch
  `codex/andhikafbry/nota-daily-trayek` `81548291`): migration
  `0019_nota_daily` — nomor Nota Dinas berurutan per `doc_date`
  (reset harian, format `MM.DD.NNN/AMI/U.6.10/NDN/YYYY`) dan `doc_date`
  terkunci sesudah nomor terbit; PDF Bagian B "Daftar Trayek" membaca
  snapshot rute booking (dedup + terurut) menggantikan daftar kosong.
  Audit: 6 file, suite 122/122. Rincian jalan-per-jalan trayek masih
  menunggu follow-up master trayek (migration 0020, belum deploy).
- **Perbaikan UX staf v1–v5** (PR #17, branch
  `codex/it.transjogja/ux-audit-improvement-v1` `776d4341`, delta
  50 file hasil resolusi overlap PR #15/#16): KPI/kalender dashboard,
  navigasi HP/tablet + akses keyboard, penyederhanaan booking +
  konfirmasi periode, prasyarat klaim + perbaikan bug pilihan bulan,
  status/filter SPM, tenggat pembayaran Nota per skema, tema
  PhotoStamp mengikuti aplikasi, kartu Dokumen Branding di home, skill
  audit UX + `docs/UX-AUDIT.md`. Pembukaan halaman langsung tanpa sesi
  kini diarahkan ke `/login` di tab yang sama; penolakan di tengah
  pengisian form tetap popup dengan isian utuh. Tanpa file `api/`,
  migration, atau dependensi baru. Pohon hasil merge terverifikasi:
  typecheck/build exit 0, suite 123/123, popup browser 41/41.
  Pengetatan tampilan yang ikut: tombol Tambah Branding menuntut izin
  `view+manage`, tautan Notifikasi digerbang `notifications.view`
  (gerbang API tidak berubah).
- **Dokumentasi + screenshot**: README diperbarui ke status v3.0 final
  dengan galeri screenshot staging live di `docs/screenshots/v3/`
  (login, dashboard, branding booking, nota dinas, klaim, SPM,
  PhotoStamp; viewport 1440×1000). Galeri lama pin v1.0.0 tetap ada
  sebagai arsip.

Catatan terbuka dari entri v3.0.0 di bawah (tarif denda branding,
`POST /pricing/app`, empat izin orphan) **masih berlaku** dan menunggu
keputusan owner.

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
