# Aturan kerja agen FIMO Core Next

Dokumen ini adalah panduan kerja untuk agen (Codex, Muse, dan agen lain) yang bekerja di repo ini. Baca README, CHANGELOG, dan docs/ARCHITECTURE.md sebelum mulai. **Instruksi owner terbaru mengalahkan dokumen historis.** Jangan menyatakan fitur tersedia tanpa bukti file, route, atau hasil eksekusi yang dapat diperiksa.

Repository `garulangit/fimo-core-next` wajib tetap **PRIVATE**. Hanya Muse (lead/integrator) yang melakukan merge ke `main`, setelah verifikasi.

## Alur kerja (wajib diikuti)

```
owner → Muse (spek) → agen (branch) → push + SHA → Muse audit diff
  → build/typecheck → migration ke staging → deploy staging
  → E2E + tes browser → lapor angka/screenshot → user tes
  → stable → snapshot main + backup + deploy prod (gas terpisah)
```

1. **Analisa dulu** → tanyakan semua hal ambigu → berhenti, tunggu GAS eksplisit yang menyebut ruang lingkup → baru bangun.
2. Satu branch per tugas (lihat skema di bawah). Push per bagian selesai; laporkan SHA lengkap 40 karakter, daftar file berubah, dan angka tes.
3. Typecheck + build API + build web harus hijau **sebelum** push.
4. Jangan merge ke main. Jangan deploy. Jangan sentuh staging live, DB staging, atau prod. Itu wilayah Muse.
5. Setelah hasil yang diminta dilaporkan, berhenti dan tunggu. Jangan melanjutkan ke tahap berikutnya tanpa instruksi.

## Skema branch

| Branch | Pemilik |
|---|---|
| `muse/fhebry14` | Muse |
| `codex/andhikafbry` | Codex A |
| `codex/it.transjogja` | Codex B |
| `codex/it.tji` | Codex (akun ketiga) |

- Satu branch per tugas, dari basis yang relevan: `main` atau HEAD staging live yang sedang berjalan. **Jangan** memakai `main` lama sebagai basis bila branch staging terakhir belum merge — tulis branch + SHA lengkap di prompt.
- Jangan rewrite history, force-push, atau menghapus branch yang sudah dipakai orang lain.
- Jangan memakai ZIP snapshot sebagai basis kerja — ZIP tidak membawa history dan membekukan base yang basi. Kerja selalu dari branch + SHA.

## Perintah yang dipakai

```bash
npm ci
npm run typecheck          # tsc --noEmit untuk api dan web
npm run build:api          # tsc -p api
npm run build:web          # next build web
```

Suite (PostgreSQL 16 + MinIO sintetis; variabel `TEST_DATABASE_URL`, `TEST_MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY` harus diekspor dulu — lihat docs/TESTING.md):

```bash
node --test --test-concurrency=1 \
  tests/bus.test.mjs tests/pricing.test.mjs tests/booking.test.mjs \
  tests/spm.test.mjs tests/nota.test.mjs tests/claim.test.mjs \
  tests/auth.test.mjs
node --test tests/platform.test.mjs
node --test tests/income-pdf.test.mjs
node tests/browser/popup-run.mjs   # tes browser popup penolakan (butuh Playwright + Chromium; DB dasar fimo_audit harus ada)
```

Hasil terakhir yang terverifikasi auditor (11 Des 2026, HEAD `cbbd392`): suite **119/119**, tes browser popup **33/33**. Jangan mengutip angka ini sebagai hasil run-mu sendiri — jalankan ulang dan laporkan angkamu.

## Data, keamanan, dan dependensi

- **Seluruh data tes harus sintetis** dalam lingkungan terisolasi. Dilarang memakai data produksi, backup, dump, password/hash asli, atau token akun nyata untuk pengujian. Jangan kirim data asli ke Codex, repo, atau chat.
- Jangan commit kredensial, cookie, token sesi, berkas environment, log mentah sensitif, hasil build, atau `node_modules`.
- Screenshot harus berasal dari aplikasi yang benar-benar berjalan; jangan gunakan mockup atau gambar generatif. Jangan menampilkan kredensial atau data nyata.
- Stack terkunci: Next.js 16, React 19, NestJS 11, Drizzle, Zod, PostgreSQL 16 native, MinIO, Docker Compose. **Tidak** memakai Supabase, Workers, Prisma, atau Better Auth.
- `lucide-react`, `pdf-lib`, FullCalendar, `echarts`, `signature_pad` sudah disetujui. Dependensi baru lainnya memerlukan persetujuan eksplisit owner. Jangan menjalankan pembaruan dependensi otomatis.
- Nama operator ketiga harus **"Vendor Outsourcing SDM"**; jangan memperkenalkan kembali nama vendor lama ("PT ERA" dilarang di kode, dokumen, label, seed, dan tes).
- Operasi Instabox hanya melalui REST resmi dengan curl, tanpa mengikuti redirect. Kunci dibaca dari environment dan tidak boleh ditampilkan. Jangan mengubah konfigurasi/infrastruktur di luar otorisasi.

## Cara membaca izin

Izin adalah **data**, bukan kode. Baca `api/src/access.ts` (`authorize()`) sebelum menyentuh apa pun yang berhubungan dengan izin:

```ts
authorize(request, permission: string | null, write = false, allowPasswordChange = false): Promise<Staff>
```

- Izin efektif dihitung ulang per request: `role_permissions` JOIN `permissions` JOIN `module_registry` (`m.enabled`) dikurangi `staff_permission_limits` per akun. **Tidak ada bypass superadmin** — superadmin lengkap lewat backfill dinamis + trigger auto-grant (migrasi `0017_permission_defaults.sql`).
- Sesi: cookie `fimo_session`, digest SHA-256 di `staff_sessions`, maks 9 sesi per akun, umur 20 jam.
- `must_change_password=true` → HTTP **428** ("Password wajib diganti"). Jangan bypass atau hapus gerbang ini.
- Izin tidak ada → HTTP **403**. Sesi tidak valid → **401**. Mutasi (write) memeriksa `Origin === WEB_ORIGIN`.
- Perubahan status modul tercatat di `module_state_history` (immutable, trigger audit) dan dikelola lewat halaman `/admin/modules` (`api/src/module-settings.ts`).
- Penolakan 403/428/401 tampil sebagai **popup/modal** (`web/lib/request-error.ts`, `web/components/RequestFeedback.tsx`, `web/components/AccessNotice.tsx`, `web/lib/page-feedback.tsx`, `web/lib/action-result.ts`, `web/components/ActionForm.tsx`, `web/components/NavigationFeedback.tsx`). Aturan UX: isian form dan file upload **tetap utuh** — tidak ada navigasi pergi, clear form, atau reload halaman karena penolakan. `forbidden()` tidak lagi dipakai di alur normal.
- Izin baru default **OFF**, kecuali superadmin. Role `custom` punya 4 izin baca (`platform.home.view`, `branding.documents.view`, `spm.view`, `photo_stamp.view`, migrasi `0018`). Jangan memberi grant sensitif ke `custom` diam-diam (`branding.total.override`, `platform.roles.manage`, `platform.settings.manage`, `platform.modules.manage`, `platform.audit.view`).

## Aturan implementasi

- **Uang memakai PostgreSQL `numeric`; PPN 11%, profit 7%.** Nominal desimal dikirim API sebagai string. Jangan memakai float JS untuk uang.
- `monthlyRevenue = Math.round(basePrice / duration)`. Snapshot harga immutable; penyesuaian hanya lewat Override Total (kunci rasio). Pricing append-only (`pricing_versions` + baris item); versi terbit tidak diedit.
- Bus punya satu master UUID; snapshot identitas historis (termasuk operator) tidak ikut berubah saat master berubah.
- Denda SPM adalah baris monitoring, bukan pengurang subsidi. Ringkasan SPM hanya menghitung penalti yang sudah ditetapkan; `determine()` hanya 5 kode terkunci (OP-001/OP-006/OP-009/OP-028 @ Rp500.000, OP-021 @ Rp1.000.000). OP-006 dengan durasi NULL atau < 180 menit adalah klarifikasi (tidak eligible).
- Dokumen FINAL dan klaim APPROVED dibekukan. Koreksi Nota baru memakai `supersedes_id`. Pengaju, verifikator, dan penyetuju klaim harus orang berbeda (pemisahan peran, berlaku juga untuk superadmin).
- **Jangan mengedit migrasi yang sudah dipush** untuk perubahan baru; tambahkan migrasi berikutnya dengan nomor urut. Mutasi dan audit yang terkait harus atomik.
- UI mengikuti stable yang tercatat, dengan perubahan eksplisit dari owner. Jangan mengubah seluruh desain sebelum satu contoh remake disetujui.

## Yang tidak boleh dilakukan agen

- Jangan menulis **CHANGELOG.md, README.md, atau log apa pun** — itu wilayah Muse. (Pengecualian: tugas dokumentasi yang secara eksplisit diperintahkan Muse, dengan branch dan ruang lingkup yang disebut.)
- Jangan mengubah `package.json` (termasuk field versi) atau file versi tanpa instruksi eksplisit.
- Jangan menyentuh `main` (tidak ada push langsung, tidak ada merge, tidak ada force-push), staging live, DB staging, atau prod.
- Jangan mengubah aturan sesi, rate limit login, `ensureDraft` (FINAL terkunci), gerbang `must_change_password`, atau `authorize()` menjadi bypass — kecuali instruksi eksplisit owner.
- Jangan mengedit migrasi lama, auth/middleware/RLS/origin, atau aturan uang/pricing/SPM/klaim di luar ruang lingkup tugas.
- Jangan mengklaim "berhasil/works/sudah deploy" tanpa bukti run (angka tes + build + screenshot dari run sendiri).

## Konflik dan laporan

Jika sumber stable, plan, atau instruksi baru saling bertentangan dan belum ada keputusan owner, **STOP pekerjaan terkait**, kutip kedua sumber, dan laporkan. Jangan memilih diam-diam. Tetap boleh menginventarisasi bukti yang tidak mengubah data.

Laporan harus berisi: nama branch + SHA lengkap 40 karakter, daftar file yang diubah/ditambah (dengan alasan singkat per file), hasil tes dengan angka (typecheck, build API, build web, suite X/Y, tes browser bila ada), keputusan yang diambil, dan hal ambigu yang masih butuh keputusan owner (tulis sebagai pertanyaan, jangan ditebak). Laporkan temuan dan kegagalan secara jujur. Build bukan tes live; screenshot bukan bukti seluruh alur.
