# Arsitektur

Rujukan: `build/auth d3a088b0b853fe8760745999fc28fdab80c99f67`, kumulatif dari branch modul pada [CHANGELOG](../CHANGELOG.md). Dokumen ini mendeskripsikan tree tersebut, bukan kondisi main sebelum integrasi.

## Komponen dan alur request

```mermaid
flowchart LR
  B[Browser] --> W[Next.js / React]
  W --> A[NestJS / Zod]
  A --> D[Drizzle / pg]
  D --> P[(PostgreSQL 16)]
  A --> M[(MinIO privat)]
```

Next App Router menyediakan halaman server dan komponen interaktif. `web/lib/bus.ts` meneruskan cookie sesi ke API internal, menggunakan origin yang dikonfigurasi dan memetakan respons 401, 403 serta 428 ke alur login/penolakan/ganti password. `web/next.config.mjs` menyediakan rewrite endpoint mutasi; pencarian global mempunyai route server Next tersendiri. API menggunakan prefix `/api`; daftar controller terdaftar di `api/src/main.ts`.

Zod memvalidasi input. Query Drizzle/pg berparameter mengakses PostgreSQL. Terdapat definisi Drizzle untuk tabel tertentu di `db.ts`; migrasi keseluruhan merupakan SQL eksplisit, **bukan seluruh schema yang dihasilkan otomatis oleh Drizzle Kit**. Startup API menjalankan 12 migrasi sesuai daftar `api/src/db.ts`, dalam transaksi dan advisory lock; versi dicatat di `schema_migrations`.

## Model data bisnis

- `buses` adalah identitas master. Modul menyimpan referensi UUID; `booking_bus_identity` membekukan snapshot, termasuk operator. `bus_usage` mempertahankan riwayat referensi sehingga master yang pernah digunakan tidak terhapus.
- Versi tarif terbit, snapshot harga dan audit dilindungi PostgreSQL. Override Total mengubah total efektif melalui rasio. Perhitungan uang, pembulatan, pajak dan subsidi berada di SQL numeric.
- Penomoran Nota dan klaim menggunakan counter/lock, bukan hitungan baris. Nota FINAL menyimpan snapshot dan objek PDF; koreksi melalui dokumen pengganti.
- Klaim memiliki item, verifikasi, histori versi dan pengarsipan. Pembatasan pelaku berlaku juga untuk superadmin. Denda dimonitor terpisah, tidak mengurangi subsidi yang dibukukan.
- Tanggal bisnis menggunakan Jakarta melalui fungsi SQL, sedangkan timestamp disimpan dengan zona waktu.

Lihat migrasi 0001–0012 dan controller terkait dalam [inventaris](INVENTORY.md). Struktur dan trigger di tree merupakan rujukan definitif, bukan diagram ini.

## Auth, sesi dan izin

`api/src/auth.ts` memverifikasi bcrypt dengan PostgreSQL pgcrypto `crypt`. Token acak disimpan dalam cookie HttpOnly SameSite=Lax; database menyimpan digest SHA-256. Cookie Secure diaktifkan jika WEB_ORIGIN menggunakan HTTPS. Sesi maksimum 20 jam dan paling banyak sembilan aktif per akun. Login pertama/reset mewajibkan perubahan password. Signup publik tidak disediakan.

Percobaan gagal dicatat dan dibatasi 10 per username atau 50 per IP dalam 15 menit. IP saat ini berasal dari socket API. **Di belakang proxy, IP dapat menjadi IP proxy bersama**; deployment publik perlu desain trusted ingress dan pengujian khusus, bukan mempercayai header klien begitu saja. Mutasi memeriksa Origin.

Tabel `permissions`, `roles`, `role_permissions`, `staff_permission_limits`, dan `module_registry` adalah data otorisasi. `authorize` menghitung ulang hak efektif pada setiap request, memeriksa akun aktif, masa sesi, first-password-change, grant, pembatasan akun dan status modul. Search dan Workspace memakai hak efektif yang sama. Admin dapat mengatur perizinan akun; penyimpanan matriks membuat role khusus akun dan mengganti grants-nya. Ini tidak mengklaim adanya halaman editor role terpisah.

## Penyimpanan objek

`api/src/objects.ts` mengimplementasikan request S3 bertanda tangan ke MinIO; `files.ts` mengelola upload, status PENDING/READY/ABANDONED, checksum dan version ID. DB menyimpan metadata/referensi, objek berada di volume MinIO. Unduhan melewati endpoint berizin. Snapshot TTD dan PDF FINAL mempertahankan objek lama. Kegagalan penyimpanan tidak boleh diperlakukan sebagai upload berhasil.

## Platform

Dashboard, Search, Notifications, Photo Stamp dan aplikasi overtime, Workspace Applications/Drive, serta Agent tersedia. Workspace adalah katalog tautan yang difilter izin, bukan salinan aplikasi pihak ketiga. Agent membaca sembilan scope SQL yang diizinkan; **bridge tanya-jawab eksternal belum terintegrasi**.

## Batas desain yang belum diverifikasi

Belum ada bukti high availability, uji beban produksi, backup/restore operasional menyeluruh, konfigurasi Tailscale atau reverse proxy HTTPS publik dalam tree. Docker Compose merupakan deployment satu host dengan volume lokal persisten.
