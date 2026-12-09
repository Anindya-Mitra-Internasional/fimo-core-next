# FIMO Core Next

Rebuild Next.js + NestJS + Drizzle + Zod, PostgreSQL dan MinIO. Tersedia 36 halaman untuk Bus, Pricing, Booking, SPM, Nota Dinas, Klaim, autentikasi, administrasi akses dan platform. Referensi presentasi FIMO v2.9.13 adalah commit `a07373c52568aa878d426fcf0f459cf0860e7a18`. Cakupan verifikasi dicatat di `VERIFICATION.md`; keberadaan halaman tidak menyatakan seluruh tampilan sudah dibandingkan piksel demi piksel.

## Menjalankan

Gunakan Node 24, npm dan PostgreSQL 16. Dari root repo, jalankan `npm ci`, `npm run typecheck`, `npm run build:api`, lalu `npm run build:web`. Jalankan `npm run start:api` dengan `DATABASE_URL` dan `WEB_ORIGIN`. Migrasi berjalan saat API mulai, dalam transaksi dengan advisory lock. Web memakai `API_INTERNAL_URL` untuk akses Nest dan `WEB_ORIGIN` yang sama untuk mutasi. Tetapkan URL internal API saat build dan runtime. Jalankan `npm run start:web` di proses terpisah.

Compose menyediakan web, API, PostgreSQL, dan MinIO privat. Tetapkan `POSTGRES_PASSWORD`, `DATABASE_URL` (host `postgres`, database `postgres`), `MINIO_ROOT_USER`, dan `MINIO_ROOT_PASSWORD`, kemudian jalankan `docker compose up --build`. Origin web bawaan adalah `http://localhost:3000`.

## Kontrak Modul Bus

- Izin baca dan kelola terdaftar di database. API memeriksa digest sesi, masa berlaku, akun aktif, grant per role, pembatasan per akun, dan status modul pada setiap permintaan. Auth menerbitkan sesi setelah verifikasi password. Tes membuat identitas sintetis di database disposable. Aplikasi tidak menyediakan penerbit sesi uji.
- `GET /api/buses?q=...` mencari lintas atribut. `POST /api/buses` hanya mewajibkan `no_polisi`. `PATCH /api/buses/:id` menerima subset atribut master. `DELETE /api/buses/:id` mengembalikan 204 saat berhasil atau 409 bila bus pernah dipakai.
- Modul pemakai mencatat UUID objek sumber, jenis penggunaan dan UUID bus ke `bus_usage` dalam transaksi yang sama dengan pembuatan referensinya. FK dan riwayat append-only mencegah hapus setelah pemindahan maupun pelepasan referensi. Audit master berdiri sendiri.
- Penulis Booking menyimpan pasangan `booking_id`, `bus_id` di `booking_bus_identity`. PostgreSQL membekukan identitas dari master dan mencatat pemakaian. Pembaca dokumen mengambil atribut snapshot beserta waktunya. Migrasi operator mempertahankan NULL untuk booking lama yang belum memiliki bukti operator historis.
- Kerangka menyediakan navigasi sesuai izin, tema, pencarian global/Bus, lonceng, menu akun dan navigasi mobile.

## Login dan akses awal

Setelah migrasi, operator menjalankan `node scripts/bootstrap-admin.mjs` di container API dengan JSON melalui stdin: atribut `username`, `display_name`, `password`. Simpan input di penyimpanan rahasia berizin terbatas, jangan di repo atau argumen command. Script menolak bila sudah ada superadmin aktif. Buka `/login`, lalu ganti password awal. Pembuatan akun selanjutnya melalui `/admin/users`; akun biasa mulai tanpa izin. Signup publik tidak tersedia.

Auth memakai bcrypt PostgreSQL pgcrypto, cookie HttpOnly SameSite=Lax, maksimum 9 sesi selama 20 jam, serta pembatasan 10 kegagalan/username atau 50/IP dalam 15 menit. Origin HTTPS mengaktifkan Secure pada cookie. Deployment lokal Compose memakai loopback VPS. Jangan mempercayai header IP dari klien; bila menambahkan reverse proxy publik, konfigurasi identitas IP ingress harus diuji tersendiri.

Agent membaca scope SQL yang diizinkan. Bridge percakapan eksternal belum terhubung dan UI menyatakannya.

## Pricing

Halaman `/branding/pricing` membaca versi aktif dan menerbitkan matriks harga melalui `/api/pricing/versions`. Tier duplikat untuk media, placement, dan durasi yang sama membatalkan seluruh publikasi. `POST /api/pricing/quote` menghitung nominal dan PPN di PostgreSQL serta mengembalikan nilai uang sebagai string desimal. Harga versi terbit dan audit publikasi dibekukan. Izin baca dan kelola tarif dapat diberikan terpisah.

## Tes

`npm run build:api` lalu `TEST_DATABASE_URL=... npm run test:bus` dan `TEST_DATABASE_URL=... npm run test:pricing` menjalankan SQL, API dan restart Nest. URL harus menuju PostgreSQL loopback dengan hak membuat database. Runner hanya menghapus database acak buatannya.

Untuk perbandingan Chromium, jalankan `FIMO_STABLE_DIR=/path/ke/checkout-stable TEST_DATABASE_URL=... npm run test:browser` sesudah kedua build. Runner memerlukan Python Playwright, Pillow, dan Chromium di workspace pengujian. Ia merender komponen dari SHA pinned dengan fixture lokal, menjalankan aplikasi rebuild dengan PostgreSQL sintetis, dan menulis hasil serta tangkapan layar ke direktori yang dicetak saat selesai.
