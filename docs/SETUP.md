# Setup lokal dan Docker Compose

## Prasyarat dan sumber

Gunakan Node.js 24, npm, PostgreSQL 16 dengan pgcrypto, MinIO, serta Docker Engine/Compose v2 jika memilih container. Browser test memerlukan Python Playwright, Chromium dan Pillow yang sudah tersedia pada lingkungan uji; pemasangan dependensi baru memerlukan persetujuan owner.

Checkout `build/auth d3a088b0b853fe8760745999fc28fdab80c99f67`. Branch dokumentasi sendiri tidak dapat dibuild. Daftar skrip yang benar-benar ada terdapat di [package.json](https://github.com/garulangit/fimo-core-next/tree/d3a088b0b853fe8760745999fc28fdab80c99f67/package.json). Tidak ada skrip `npm run dev` maupun `.env.example` pada pin ini.

```bash
npm ci
npm run typecheck
npm run build:api
npm run build:web
```

## Environment

| Variabel | Proses | Penggunaan |
|---|---|---|
| DATABASE_URL | API/bootstrap | URL PostgreSQL; database dan kredensial disiapkan operator |
| WEB_ORIGIN | API dan web | Origin browser tepat, termasuk port; harus sama pada kedua proses |
| API_INTERNAL_URL | build/runtime web | Alamat API yang dapat diakses Next; lokal http://127.0.0.1:3001, Compose http://api:3001 |
| PORT | API | Default 3001 |
| MINIO_ENDPOINT | API | Endpoint MinIO, lokal atau http://minio:9000 di Compose |
| MINIO_BUCKET | API | Default fimo-private |
| MINIO_ACCESS_KEY / MINIO_SECRET_KEY | API | Kredensial privat MinIO |
| POSTGRES_PASSWORD | Compose | Password PostgreSQL |
| MINIO_ROOT_USER / MINIO_ROOT_PASSWORD | Compose | Kredensial MinIO; dipetakan ke variabel API oleh Compose |
| NEXT_TELEMETRY_DISABLED | build/web, opsional | 1 untuk mematikan telemetry Next |

Jangan menyimpan nilai rahasia di Git. Backend tidak otomatis memuat file .env melalui dotenv. Untuk proses lokal, variabel harus diekspor/injeksi oleh shell atau process manager. Nilai API_INTERNAL_URL perlu ditetapkan pada waktu build **dan** runtime karena rewrite Next dibuat saat build.

## Proses lokal

Siapkan PostgreSQL dan MinIO lokal terlebih dahulu. Gunakan kredensial sintetis untuk eksperimen. Injeksi environment privat, lalu pada terminal API:

```bash
npm run build:api
npm run start:api
```

Pada terminal web dengan environment yang konsisten:

```bash
npm run build:web
npm run start:web
```

Untuk pengembangan interaktif, jalankan `npx --no-install next dev web --hostname 127.0.0.1 --port 3000`. Untuk API gunakan `npx --no-install tsc -p api --watch` dan `node --watch dist/api/main.js` di proses terpisah. Ini perintah dari dependensi yang sudah terpasang, bukan npm script tambahan.

Migrasi dijalankan API saat startup. Buka `http://localhost:3000/login` jika WEB_ORIGIN ditetapkan ke origin tersebut. Jangan mencampur localhost dan 127.0.0.1 saat menguji form karena pemeriksaan Origin.

## Docker Compose

Buat file environment privat di luar repository dengan format berikut. Semua placeholder harus diganti oleh operator:

```dotenv
POSTGRES_PASSWORD=<password-PostgreSQL>
DATABASE_URL=postgresql://postgres:<password-yang-di-URL-encode>@postgres:5432/postgres
MINIO_ROOT_USER=<user-MinIO>
MINIO_ROOT_PASSWORD=<password-MinIO>
WEB_ORIGIN=http://localhost:3000
```

```bash
docker compose --env-file /path/privat/fimo.env config --quiet
docker compose --env-file /path/privat/fimo.env up -d --build
docker compose --env-file /path/privat/fimo.env ps
```

Compose membangun image aplikasi dan MinIO, memakai PostgreSQL 16 Alpine, serta volume `pgdata` dan `objects`. Web hanya dipublikasikan pada **127.0.0.1:3000**. PostgreSQL, API dan MinIO tidak dipublikasikan langsung ke host dalam konfigurasi ini. Jangan menggunakan `down -v` pada instalasi yang datanya harus disimpan.

## Bootstrap akun pertama

Sesudah API siap, siapkan JSON privat dengan atribut `username`, `display_name`, `password`; password minimal 12 karakter dan maksimum 72 byte. Gunakan file lokal berizin terbatas, bukan argumen command atau file dalam repo.

```bash
docker compose --env-file /path/privat/fimo.env exec -T api \
  node scripts/bootstrap-admin.mjs < /path/privat/initial-admin.json
```

Untuk proses lokal: `node scripts/bootstrap-admin.mjs < /path/privat/initial-admin.json` dengan DATABASE_URL terinjeksi. Script menolak bila superadmin aktif sudah ada. Login pertama wajib mengganti password. Akun selanjutnya dibuat dari `/admin/users`; akun biasa mulai tanpa grant.

## Diagnosis awal

- API gagal mulai: periksa DATABASE_URL, WEB_ORIGIN dan hak migrasi/pgcrypto.
- Form ditolak 403: cocokkan Origin browser dengan WEB_ORIGIN.
- Halaman meminta ganti password: selesaikan first-password-change.
- Unggahan gagal: periksa kredensial, endpoint dan persistensi MinIO.
- Jangan menyalin log berisi rahasia ke issue atau dokumentasi.
