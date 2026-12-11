# Arsitektur — FIMO Core Next v3.0.0

Dokumen ini mendeskripsikan arsitektur repo pada `main` v3.0.0 (merge PR #11, 11 Desember 2026). Rujukan definitif adalah kode dan migrasi di tree — diagram dan ringkasan di sini tidak menggantikan keduanya. Bila dokumen ini bertentangan dengan kode, kode yang benar dan dokumen harus diperbaiki.

## Komponen dan alur request

```mermaid
flowchart LR
  B[Browser] --> W[Next.js / React]
  W -->|cookie fimo_session| A[NestJS / Zod]
  A --> D[Drizzle / pg]
  D --> P[(PostgreSQL 16)]
  A --> M[(MinIO privat)]
```

| Komponen | Isi |
|---|---|
| `web/` | Next.js 16 App Router — halaman server + komponen interaktif; `web/lib/bus.ts` meneruskan cookie sesi ke API internal; `web/next.config.mjs` menyediakan rewrite endpoint |
| `api/src/` | NestJS 11 — controller, `authorize()`, Drizzle, layanan objek/PDF; prefix `/api`; controller terdaftar di `api/src/main.ts` |
| `db/migrations/` | 18 migrasi SQL eksplisit (`0001`–`0018`); dijalankan API saat startup, dalam transaksi + advisory lock; versi dicatat di `schema_migrations` |
| `shared/` | Kode bersama web/API |
| `compose.yaml` | 4 layanan: `web` (:3000), `api` (:3001), `postgres`, `minio` — satu host, volume persisten |
| `tests/` | Suite SQL/API (`node --test`) + tes browser Playwright (`tests/browser/`) |
| `scripts/` | `bootstrap-admin.mjs` (pembuatan akun pertama oleh operator) |

Zod memvalidasi input. Query Drizzle/pg berparameter mengakses PostgreSQL. Terdapat definisi Drizzle untuk tabel tertentu di `api/src/db.ts`; **migrasi keseluruhan merupakan SQL eksplisit, bukan schema yang dihasilkan otomatis oleh Drizzle Kit**. Tanggal bisnis memakai Jakarta melalui fungsi SQL; timestamp disimpan dengan zona waktu.

## Modul dan data kunci

| Modul | Migrasi | Tabel / data kunci | Halaman utama |
|---|---|---|---|
| **Bus** | `0001` | `buses` (master, `bus_id` UUID), `bus_usage` (riwayat referensi — master yang pernah dipakai tidak terhapus), `booking_bus_identity` (snapshot identitas beku, termasuk operator) | `/branding/buses` |
| **Pricing** | `0003`, `0015`, `0016` | `pricing_versions` (append-only), `pricing_rows` (item per placement/durasi), `pricing_publish_audit`, `branding_app_prices` (Home Slide / Pop Up), `branding_penalty_rates` | `/branding/pricing` |
| **Booking** | `0002`, `0004`, `0005`, `0006`, `0013`, `0014` | `booking_details` (transaksi + snapshot harga), `booking_slots` (placement per slot, overlap dicek trigger DB), `branding_installments` (jadwal termin PKS), `branding_app_bookings` | `/branding/bookings` |
| **SPM** | `0008` | `spm_findings`, katalog tarif SPM (53 kode referensi), denda sebagai baris monitoring | `/spm` |
| **Nota Dinas** | `0009` | `notas` (nomor terserialisasi `MM.DD.NNN/AMI/U.6.10/NDN/YYYY` via trigger + advisory lock/counter, snapshot + PDF FINAL) | `/branding/documents` |
| **Klaim** | `0010` | `claims`, `claim_items`, verifikasi per item (bulk upsert), histori versi, pengarsipan | `/claim` |
| **Platform** | `0007`, `0011` | `notifications`, `files`/`file_objects` (metadata + status PENDING/READY/ABANDONED, checksum, version ID), `admin_documents`, `bus_photos`, `expiration_letters` | `/home`, `/search`, `/notifications`, `/workspace` |
| **Auth & izin** | `0012`, `0017`, `0018` | `staff`, `staff_sessions`, `permissions`, `roles`, `role_permissions`, `staff_permission_limits`, `module_registry`, `module_state_history` | `/login`, `/admin/users`, `/admin/modules` |

Penomoran Nota dan klaim memakai counter/lock, bukan hitungan baris (`count+1` dilarang — rawan duplikat). Nota FINAL menyimpan snapshot dan objek PDF; koreksi memakai dokumen pengganti (`supersedes_id`).

## Auth, sesi, dan izin

### Sesi

`api/src/auth.ts` memverifikasi bcrypt dengan PostgreSQL pgcrypto `crypt` (hash GoTrue, prefix `$2a$10$`). Token acak disimpan dalam cookie HttpOnly SameSite=Lax (`fimo_session`); database menyimpan digest SHA-256 di `staff_sessions`. Cookie Secure aktif bila `WEB_ORIGIN` memakai HTTPS. Sesi maksimum **20 jam**, paling banyak **9 aktif per akun**. Login pertama / reset mewajibkan ganti password. Signup publik tidak tersedia.

Percobaan gagal dibatasi **10 per username atau 50 per IP dalam 15 menit**. IP saat ini berasal dari socket API — di belakang proxy, IP dapat menjadi IP proxy bersama; deployment publik perlu desain trusted ingress dan pengujian khusus, bukan mempercayai header klien begitu saja. Mutasi memeriksa `Origin === WEB_ORIGIN` (exact-match; satu origin — dukungan multi-origin belum ada di kode).

### Izin adalah data

Tabel `permissions`, `roles`, `role_permissions`, `staff_permission_limits`, dan `module_registry` adalah data otorisasi. `authorize()` di `api/src/access.ts` menghitung ulang hak efektif pada **setiap request**:

```sql
-- ringkas: grant role → JOIN permissions → JOIN module_registry (m.enabled)
-- → dikurangi staff_permission_limits per akun → diurutkan per permission
```

- **Tidak ada bypass superadmin.** Superadmin lengkap lewat backfill dinamis (`SELECT code FROM permissions`, migrasi `0017_permission_defaults.sql`) + trigger auto-grant izin baru — bukan lewat pengecualian di kode. Tes menegaskan 0 izin hilang.
- Izin baru default **OFF**, kecuali superadmin. Role `custom` mendapat tepat 4 izin baca (migrasi `0018_custom_read_defaults.sql`): `platform.home.view`, `branding.documents.view`, `spm.view`, `photo_stamp.view`.
- Akun `must_change_password=true` → HTTP **428**. Izin tidak ada → **403**. Sesi tidak valid → **401**.
- Perubahan status modul tercatat di `module_state_history` (immutable, trigger audit dari migrasi `0017`) dan dikelola lewat halaman `/admin/modules` (`api/src/module-settings.ts`, modul `platform` dilindungi). Perubahan SQL langsung tercatat dengan `staff_id=NULL` dan `db_actor=session_user`.
- Admin dapat mengatur perizinan akun; penyimpanan matriks membuat role khusus akun dan mengganti grants-nya.
- Jumlah izin: repo men-seed **49** (migrasi `0001`/`0003`/`0004`/`0008`/`0010`/`0011`/`0012`); staging mencatat **53** — 4 sisanya (`platform.audit.view`, `platform.modules.manage`, `platform.settings.manage`, `workspace.view`) adalah orphan dari upsert prod stable saat migrasi rehearsal, tidak direferensikan kode mana pun, dan belum diputuskan mau di-seed atau dihapus. Matriks audit: [docs/audit-permission-role.tsv](audit-permission-role.tsv).

## Mekanisme popup penolakan (v3.0.0)

Sejak v3.0.0, penolakan **tidak lagi** melempar user ke halaman penuh "Akses dibatasi" atau redirect yang membuang halaman. Aturan UX (keputusan owner 11 Des 2026): semua penolakan 403/428/401 tampil sebagai popup/modal di atas halaman yang sedang dibuka; **isian form dan file upload tetap utuh**.

| Komponen | Peran |
|---|---|
| `web/lib/request-error.ts` | `RequestError(status, message)` + `failureMessage()` (pesan per status) + tipe `ActionResult = {error?, redirect?}` |
| `web/lib/bus.ts` | `apiRequest` melempar `RequestError` (tanpa token → 401; respons tidak OK → status aslinya). Tidak ada lagi `redirect('/login')` / `redirect('/change-password')` / `forbidden()` |
| `web/lib/platform.ts`, `web/lib/claim-server.ts` | `requireContext` melempar `RequestError(403)` |
| `web/lib/action-result.ts` | `runAction()` membungkus server action — `RequestError` → kembalikan `{error}` (bukan lempar/redirect); sukses → `{redirect}` via `actionRedirect` |
| `web/lib/page-feedback.tsx` | `withRequestFeedback()` membungkus render halaman (38 file) — `RequestError` → render `<AccessNotice>`; error lain tetap dilempar |
| `web/components/RequestFeedback.tsx` | Di-mount sekali di root layout; mendengarkan event `fimo:request-rejected`, menampilkan `<dialog>` modal: judul per status, pesan, tombol [Tutup], dan untuk 401/428 tombol [Login ulang] / [Ganti kata sandi] `target="_blank"` (tab baru — selesaikan di tab baru, kembali ke tab asal, jangan reload) |
| `web/components/AccessNotice.tsx` | Kartu netral "Halaman belum dapat dibuka." + [Lihat penjelasan] + [Home]; dipakai `forbidden.tsx` / `unauthorized.tsx` |
| `web/components/ActionForm.tsx` | Pembungkus form (27 file) — `preventDefault`, `FormData` dari form yang masih ter-mount (termasuk objek `File`); bila `result.error` → tampilkan popup lalu return tanpa navigasi |
| `web/components/NavigationFeedback.tsx` + `web/lib/navigation-action.ts` + `web/lib/navigation-access.ts` | Preflight tiap klik link internal (`checkNavigation()` + peta rute→izin); bila ditolak → popup, navigasi batal |
| `web/lib/feedback-router.ts`, `web/lib/client-request.ts` | `useFeedbackRouter()` (push/replace/refresh dengan preflight); `clientFetch` (popup saat respons tidak OK, lempar `ClientRejection` agar pemanggil tidak melanjutkan navigasi) |

Batas teknis yang diterima: URL API/aset mentah yang dibuka langsung tetap mengembalikan status HTTP (JSON `{message}`) — popup hanya berlaku di dalam antarmuka aplikasi. Bukti: tes browser popup **33/33** (`node tests/browser/popup-run.mjs`, desktop + mobile); grep `forbidden(` di `web/` = 0.

## Aturan uang, pricing, SPM, klaim

- **Uang memakai PostgreSQL `numeric`; PPN 11%, profit 7%.** Nominal desimal dikirim API sebagai string. Jangan memakai float JS untuk uang.
- `monthlyRevenue = Math.round(basePrice / duration)`. Kontrak 26–34 hari lintas dua bulan: `monthlyRevenue` masuk kedua bulan (paritas stable — quirk yang diketahui, total laporan bisa dua kali kontrak).
- **Snapshot harga immutable.** Harga booking lama tidak berubah saat tarif baru terbit. Penyesuaian hanya lewat **Override Total** resmi (kunci rasio, `lib/branding-adjust.ts` di stable).
- **Pricing adalah data**: `pricing_versions` append-only + baris item per placement/durasi. Versi terbit tidak diedit. Harga PDF adalah bruto termasuk PPN; sistem menyimpan DPP dan menambahkan PPN 11%.
- **Denda SPM adalah baris monitoring terpisah, bukan pengurang subsidi.** Formula subsidi tetap. Ringkasan SPM hanya menghitung penalti yang sudah ditetapkan (keputusan owner, opsi a). `determine()` hanya 5 kode terkunci: OP-001, OP-006, OP-009, OP-028 @ Rp500.000 dan OP-021 @ Rp1.000.000. OP-006 durasi NULL atau < 180 menit = klarifikasi (tidak eligible); tepat 180 masuk pemeriksaan.
- **Tarif denda branding** (outdoor 1% / indoor 0,5% / aplikasi 1% per hari, mengalir ke pendapatan + klaim) adalah buatan Codex dan **belum disahkan owner** — ikut ke main v3.0.0 apa adanya (lihat merge commit). Jangan menganggapnya keputusan owner.
- **`POST /pricing/app` dapat mengubah harga tanpa versi/audit** — melanggar aturan pricing append-only. Nasibnya belum diputuskan owner. Booking lama aman (gross tersimpan di booking).
- Klaim menggabungkan Branding + SPM; verifikasi per item memakai bulk upsert, validasi depan, dan verifikasi sesudah tulis. Pengaju, verifikator, dan penyetuju harus orang berbeda (berlaku juga untuk superadmin). Dokumen FINAL dan klaim APPROVED dibekukan.
- Operator ketiga = **"Vendor Outsourcing SDM"**. "PT ERA" dilarang di kode, dokumen, label, seed, dan tes.

## Penyimpanan objek

`api/src/objects.ts` mengimplementasikan request S3 bertanda tangan ke MinIO; `api/src/files.ts` mengelola upload, status PENDING/READY/ABANDONED, checksum, dan version ID. DB menyimpan metadata/referensi; objek berada di volume MinIO. Unduhan melewati endpoint berizin. Snapshot TTD dan PDF FINAL mempertahankan objek lama. Kegagalan penyimpanan tidak boleh diperlakukan sebagai upload berhasil.

## Platform

Dashboard operasional (`/` — kalender operasional FullCalendar, KPI pendapatan), Search global, Notifications, PhotoStamp + aplikasi overtime (laporan lembur PDF), Workspace Applications/Drive (katalog tautan yang difilter izin, bukan salinan aplikasi pihak ketiga), serta Agent (membaca scope SQL yang diizinkan; **bridge tanya-jawab eksternal belum terintegrasi**).

## Invarian — tidak boleh dilanggar

1. Uang selalu `numeric` di PostgreSQL; tidak pernah float JS.
2. Snapshot harga immutable; penyesuaian hanya Override Total.
3. Pricing append-only; versi terbit tidak diedit.
4. Migrasi yang sudah dipush tidak diedit; perubahan baru = migrasi berikutnya.
5. Izin adalah data; tidak ada bypass superadmin di kode; izin baru default OFF.
6. `must_change_password` (428), batas sesi, rate limit, dan pemeriksaan Origin tidak diubah sepihak.
7. Denda SPM bukan pengurang subsidi; ringkasan hanya penalti yang sudah ditetapkan.
8. Dokumen FINAL dan klaim APPROVED dibekukan; koreksi Nota memakai `supersedes_id`.
9. Penomoran memakai counter/lock, bukan `count+1`.
10. "PT ERA" dilarang; operator ketiga = "Vendor Outsourcing SDM".
11. Semua data tes sintetis; tidak ada data asli, backup prod, hash/password asli, atau token di repo atau di tangan agen pengembang.
12. Tidak ada layanan berbayar; tidak ada push langsung ke `main`; tidak ada force-push; Muse yang merge.

## Batas desain yang belum diverifikasi

Belum ada bukti high availability, uji beban produksi, backup/restore operasional menyeluruh, konfigurasi Tailscale, atau reverse proxy HTTPS publik dalam tree. Docker Compose merupakan deployment satu host dengan volume lokal persisten. Footer masih menampilkan label versi lama (`v.2.9.13`, hardcode di `web/components/AppFooter.tsx`) — penyatuan konstanta versi dikerjakan di branch terpisah. `MonthlyRevenueChart.tsx` + `ModuleTrendChart` adalah dead code; `echarts` kemungkinan menjadi dependensi tak terpakai.
