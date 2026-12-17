# FIMO Core Next

**FIMO — Fleet Integrated Management & Operations.** Sistem Informasi Manajemen Terpadu untuk unit transportasi TransJogja (PT AMI). *FMS handles the buses, FIMO handles the business.*

Aplikasi web internal untuk mengelola sisi bisnis operasional TransJogja: branding bus dan aplikasi, nota dinas, klaim subsidi, pemantauan SPM, dan ringkasan operasional. Dibangun dengan Next.js + NestJS + Drizzle + Zod + PostgreSQL + MinIO, berjalan sebagai satu aplikasi dengan satu database. Bukan SaaS, bukan ERP, dan bukan aset resmi kantor — ini inisiatif pribadi yang dipakai sebagai alat bantu tidak resmi di lingkungan kerja.

## Struktur aplikasi

| Lapisan | Isi |
|---|---|
| **Antarmuka** | Next.js (App Router), dua gaya tampilan yang bisa dipilih per akun di Pengaturan: **Klasik** dan **UX 2**, masing-masing dengan mode terang/gelap/sistem |
| **API** | NestJS, validasi Zod, izin diperiksa ulang pada setiap request |
| **Data** | PostgreSQL, migrasi SQL berurutan, uang sebagai `numeric` |
| **Berkas** | MinIO (S3 privat) untuk dokumen dan tanda tangan |
| **Modul** | Bus, Pricing, Booking Branding, Nota Dinas, Klaim Subsidi, SPM, Ringkasan Operasional, PhotoStamp, administrasi pengguna/izin |
| **Integrasi** | Google Sheets (Ringkasan Operasional, baca saja via service account), akses data baca saja berbasis scope SQL |

> **Status: v3.0.0 finalisasi 16 Desember 2026** — UX Next V2, modul Ringkasan Operasional, dan pilihan Tema Klasik/UX 2 live di staging (footer `v.3.0.0`), sudah merge ke `main` (PR #20, CI hijau); produksi gerbang persetujuan terpisah. Rilis awal PR #11 (11 Desember), penyelesaian PR #15–#17 (14 Desember), CI cek-saja PR #19. Prod sandbox disiapkan di THOR-PC; server kantor tujuan produksi final. Repository ini **PRIVATE**.

## Apa yang dikerjakan aplikasi ini

| Modul | Isi | Halaman utama |
|---|---|---|
| **Bus** | Master armada (satu `bus_id` sebagai identitas hidup), CRUD, pencarian, riwayat pemakaian, pembatasan penghapusan | `/branding/buses` |
| **Pricing** | Versi tarif append-only, publikasi immutable, perhitungan quote, Branding Aplikasi (Home Slide / Pop Up) | `/branding/pricing` |
| **Booking** | Transaksi branding (outdoor + indoor + aplikasi), kanban, riwayat, dokumen, rekap bus, termin PKS | `/branding/bookings` |
| **SPM** | Tarif SPM, temuan, rekonsiliasi, pemetaan operator, denda sebagai baris monitoring (bukan pengurang subsidi) | `/spm` |
| **Nota Dinas** | Penomoran per tanggal terbit (reset harian, tanggal terkunci sesudah nomor terbit), tanda tangan, status DRAFT → FINAL, PDF FINAL dengan Daftar Trayek dari snapshot booking | `/branding/documents` |
| **Klaim** | Klaim subsidi (Branding + SPM), verifikasi per item, pemisahan pengaju / verifikator / penyetuju | `/claim` |
| **Ringkasan Operasional** | Enam metrik bus + penumpang per trayek per bulan dari Google Sheet (Refresh manual); Transaksi & Penumpang (Beta, tanpa nominal) | `/operasional/bus` |
| **Auth & Platform** | Login username + password, administrasi izin, dashboard operasional (kalender), pencarian, notifikasi, PhotoStamp / laporan lembur, Workspace, akses data baca saja | `/login`, `/home`, `/admin/users` |

Detail per modul dan route ada di [docs/INVENTORY.md](docs/INVENTORY.md).

## Tampilan aplikasi

Screenshot staging live v3.0.0 finalisasi (16 Desember 2026, viewport 1440×1000, gaya UX 2). Galeri lengkap ada di [docs/SCREENSHOTS.md](docs/SCREENSHOTS.md).

![Login](docs/screenshots/v3/01-login.jpg)

![Dashboard operasional](docs/screenshots/v3/02-dashboard.jpg)

![Booking branding](docs/screenshots/v3/03-branding-booking.jpg)

![Nota Dinas](docs/screenshots/v3/04-nota-dinas.jpg)

![Klaim subsidi](docs/screenshots/v3/05-klaim.jpg)

![SPM](docs/screenshots/v3/06-spm.jpg)

![Ringkasan Operasional — Operasional Bus](docs/screenshots/v3/07-operasional-bus.jpg)

![Ringkasan Operasional — Transaksi & Penumpang](docs/screenshots/v3/08-operasional-transaksi.jpg)

## Stack

| Lapisan | Teknologi |
|---|---|
| Web | Next.js 16 + React 19 (App Router) |
| API | NestJS 11 + Zod |
| Data | Drizzle ORM + PostgreSQL 16 native (SQL eksplisit via migrasi) |
| Objek | MinIO (S3 privat) |
| Orkestrasi | Docker Compose — 4 layanan: `web`, `api`, `postgres`, `minio` |

**Yang sengaja TIDAK dipakai:** Supabase, Cloudflare Workers, Prisma, Better Auth. Dependensi yang sudah disetujui pemilik proyek: `lucide-react`, `pdf-lib`, FullCalendar, `echarts`, `signature_pad`. Dependensi baru lainnya butuh persetujuan eksplisit pemilik proyek.

## Arsitektur singkat

```text
Browser → Next.js (web, :3000) → NestJS (api, :3001) → PostgreSQL 16 / MinIO
```

- Web meneruskan cookie sesi ke API internal dan menampilkan penolakan sebagai popup (bukan halaman penuh) — lihat [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- API memvalidasi input dengan Zod, mengakses PostgreSQL lewat query berparameter (Drizzle/pg), dan menjalankan migrasi saat startup (19 migrasi, `0001`–`0019`, dicatat di `schema_migrations`).
- Uang dihitung dengan PostgreSQL `numeric`; API mengirim nominal desimal sebagai string. Tidak ada float JS untuk uang.
- Satu master Bus (`bus_id` UUID); dokumen historis memakai snapshot identitas yang dibekukan saat ditulis.

Arsitektur lengkap: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Menjalankan

### Prasyarat

Node.js 24, npm, PostgreSQL 16 dengan `pgcrypto`, MinIO, dan Docker Engine/Compose v2 (bila memakai container). Tes browser memerlukan Python Playwright + Chromium.

### Lokal (dev)

```bash
git clone https://github.com/garulangit/fimo-core-next.git
cd fimo-core-next
npm ci
npm run typecheck
npm run build:api
npm run build:web
```

Siapkan PostgreSQL dan MinIO lokal, lalu ekspor variabel lingkungan (backend **tidak** memuat `.env` otomatis):

| Variabel | Dipakai | Keterangan |
|---|---|---|
| `DATABASE_URL` | API / bootstrap | URL PostgreSQL |
| `WEB_ORIGIN` | API + web | Origin browser persis, termasuk port; harus sama di kedua proses |
| `API_INTERNAL_URL` | web (build + runtime) | Alamat API yang bisa dijangkau Next; lokal `http://127.0.0.1:3001`, Compose `http://api:3001` |
| `PORT` | API | Default `3001` |
| `MINIO_ENDPOINT`, `MINIO_BUCKET`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY` | API | Endpoint + kredensial MinIO privat |
| `POSTGRES_PASSWORD`, `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` | Compose | Kredensial layanan Compose |

Jalankan API dan web di terminal terpisah:

```bash
npm run start:api   # node dist/api/main.js
npm run start:web   # next start web
```

Untuk pengembangan interaktif: `npx --no-install next dev web --hostname 127.0.0.1 --port 3000` (web) dan `npx --no-install tsc -p api --watch` + `node --watch dist/api/main.js` (API). Buka `http://localhost:3000/login`. Jangan mencampur `localhost` dan `127.0.0.1` saat menguji form — pemeriksaan Origin bersifat exact-match.

Akun pertama dibuat operator lewat `scripts/bootstrap-admin.mjs`. **Signup publik tidak tersedia.**

### Docker Compose (staging)

```bash
docker compose --env-file /path/privat/fimo.env up -d --build
```

File environment dibuat di luar repository (jangan commit kredensial). Detail lengkap: [docs/SETUP.md](docs/SETUP.md) dan [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Model izin (ringkas)

Izin adalah **data**, bukan kode:

- Tabel `permissions` (registry), `role_permissions`, `staff_permission_limits`, `module_registry`.
- `authorize()` di `api/src/access.ts` menghitung ulang izin efektif pada **setiap request**: grant role → dikurangi pembatasan akun → difilter modul yang aktif (`module_registry.enabled`). **Tidak ada bypass superadmin** — superadmin mendapat semua izin lewat backfill dinamis + trigger auto-grant (migrasi `0017`), bukan lewat pengecualian kode.
- Izin baru default **OFF**, kecuali superadmin. Role `custom` mendapat 4 izin baca: `platform.home.view`, `branding.documents.view`, `spm.view`, `photo_stamp.view` (migrasi `0018`).
- Perubahan status modul tercatat di `module_state_history` (immutable, trigger audit) dan dikelola lewat halaman `/admin/modules`.
- Gerbang keamanan yang tidak boleh diubah sepihak: `must_change_password` (HTTP 428), sesi maks 9 per akun / umur 20 jam, rate limit login (10/username, 50/IP per 15 menit), pemeriksaan Origin pada mutasi.
- Penolakan 403/428/401 tampil sebagai **popup/modal** di atas halaman yang sedang dibuka; isian form dan file upload tetap utuh. Pengecualian: pembukaan halaman langsung tanpa sesi (401 tanpa konteks form) diarahkan ke `/login` di tab yang sama. Detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Aturan uang (tidak boleh dilanggar)

- Uang memakai PostgreSQL `numeric`; nominal desimal dikirim API sebagai string.
- **PPN 11%**, profit 7%. `monthlyRevenue = Math.round(basePrice / duration)`.
- Snapshot harga **immutable** — harga booking lama tidak berubah saat tarif baru terbit. Penyesuaian hanya lewat **Override Total** resmi (kunci rasio).
- Pricing adalah data: `pricing_versions` append-only + baris item per placement/durasi. Versi yang sudah terbit tidak diedit.
- Denda SPM adalah **baris monitoring terpisah**, bukan pengurang subsidi. Ringkasan SPM hanya menghitung penalti yang sudah ditetapkan (keputusan pemilik proyek, opsi a); `determine()` hanya untuk 5 kode terkunci: OP-001, OP-006, OP-009, OP-028 @ Rp500.000 dan OP-021 @ Rp1.000.000.
- Operator ketiga memakai label generik **"Vendor Outsourcing SDM"**. String "PT ERA" dilarang di kode, dokumen, label, seed, dan tes.

## Versi dan rilis

- **Semver, patch adalah bilangan bulat tak terbatas** — revisi kecil hanya menaikkan patch (2.9.99 → 2.9.100 sah); minor/major hanya untuk rilis yang memang lebih besar.
- **Versi adalah satu sumber kebenaran** (satu konstanta; footer membaca dari konstanta itu; `package.json` disamakan). **Pemelihara proyek menulis CHANGELOG** — kontributor tidak menulis CHANGELOG, README, atau log.
- **Production hanya bergerak atas persetujuan eksplisit yang menyebut target dan versi.** "Oke"/"lanjut" bukan izin deploy.
- Alur rilis: branch fitur → push + SHA → peninjauan diff oleh pemelihara proyek → build/typecheck → migration ke staging → deploy staging → E2E + tes browser → lapor angka/screenshot → pengujian pengguna → stable → snapshot `main` + backup + deploy prod (persetujuan terpisah).
- CI hanya cek, **tanpa auto-deploy**. Tidak ada push langsung ke `main`, tidak ada force-push; semua perubahan lewat branch + PR; **pemelihara proyek yang melakukan merge**, kontributor tidak merge.

> Catatan: sejak PR #13 (11 Desember 2026), versi sudah satu sumber kebenaran — konstanta `APP_VERSION` di `web/lib/version.ts`, footer membaca dari konstanta itu, dan `package.json` disamakan. Label footer kini menampilkan versi berjalan (`v.3.0.0`).

## Skema branch

| Pola branch | Keterangan |
|---|---|
| `feature/<nama>/<tugas>` | pekerjaan fitur oleh kontributor |
| `fix/<nama>/<tugas>` | perbaikan |
| `docs/<nama>/<tugas>` | dokumentasi |

Satu branch per tugas, dari basis yang relevan (main atau HEAD staging live — bukan dari branch lama yang basi). Panduan lengkap untuk kontributor: [AGENT.md](AGENT.md). Cara kontribusi: [CONTRIBUTING.md](CONTRIBUTING.md).

## Aturan mengikat

- **Tanpa layanan berbayar.** Workers Paid dan semua yang berbayar ditolak permanen.
- **Pengujian hanya memakai data sintetis.** Jangan memasukkan data asli, backup produksi, hash/password asli, token, atau dump DB ke repo atau percakapan kerja. Akses staging, produksi, dan database dibatasi pada pemelihara proyek.
- Jangan commit kredensial, cookie, token sesi, file environment, atau `node_modules`.
- "Jangan percaya laporan, percaya bukti" — klaim "berhasil" harus didukung pengujian nyata.

## Dokumentasi

- [AGENT.md](AGENT.md) — panduan kerja kontributor di repo ini
- [CONTRIBUTING.md](CONTRIBUTING.md) — cara kontribusi
- [CHANGELOG.md](CHANGELOG.md) — riwayat rilis (ditulis pemelihara proyek)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — arsitektur, modul, izin, invarian
- [docs/SETUP.md](docs/SETUP.md) — setup lokal dan Compose
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — staging dan rencana produksi
- [docs/TESTING.md](docs/TESTING.md) — pengujian dan bukti
- [docs/INVENTORY.md](docs/INVENTORY.md) — inventaris tree (halaman, route API, migrasi)
- [docs/SCREENSHOTS.md](docs/SCREENSHOTS.md) — galeri screenshot aplikasi berjalan
- [docs/audit-permission-role.tsv](docs/audit-permission-role.tsv) — matriks audit izin × role

> Catatan: beberapa dokumen di `docs/` (SETUP, DEPLOYMENT, TESTING, INVENTORY, RELEASE) masih merujuk pin v1.0.0 (`build/auth`) dan angka pengujian 9 Desember 2026. Isi teknisnya masih berlaku sebagai rujukan, tetapi angka/statusnya akan diperbarui menyusul. Galeri screenshot sudah diperbarui ke staging live v3.0.0 (`docs/screenshots/v3/`). Dokumen yang menjadi sumber kebenaran saat ini adalah README ini, AGENT.md, CHANGELOG.md, dan docs/ARCHITECTURE.md.

## Batas yang diketahui

- Tarif denda branding (outdoor 1% / indoor 0,5% / aplikasi 1% per hari) dan `POST /pricing/app` (mutable tanpa audit/versi) **ikut ke main v3.0.0 apa adanya dan belum disahkan pemilik proyek** — keduanya masih menunggu keputusan pemilik proyek (lihat merge commit v3.0.0).
- 4 izin `platform.audit.view`, `platform.modules.manage`, `platform.settings.manage`, `workspace.view` ada di staging sebagai orphan (upsert dari prod stable saat migrasi rehearsal) dan belum diputuskan mau di-seed di repo atau dihapus dari staging.
- HTTPS publik, Tailscale, dan reverse proxy belum dikonfigurasi dalam tree; Compose adalah deployment satu host.
- `MonthlyRevenueChart.tsx` + `ModuleTrendChart` adalah dead code sejak panel grafik dihapus dari dashboard; `echarts` kemungkinan menjadi dependensi tak terpakai — dibersihkan di tupersetujuan terpisah.
- Fitur tanya-jawab belum tersedia; akses data eksternal saat ini baca saja berbasis scope SQL.
