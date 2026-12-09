# FIMO Core Next

Modul Bus tersedia di `/branding/buses`. Halaman Next.js dan pencarian header memakai API Nest di `/api/buses`. PostgreSQL menyimpan master, izin, audit, referensi pemakaian dan snapshot identitas booking. Perbandingan tampilan mengacu pada FIMO v2.9.13, commit `a07373c52568aa878d426fcf0f459cf0860e7a18`.

## Menjalankan

Gunakan Node 24, npm dan PostgreSQL 16. Dari root repo, jalankan `npm ci`, `npm run typecheck`, `npm run build:api`, lalu `npm run build:web`. Jalankan `npm run start:api` dengan `DATABASE_URL` dan `WEB_ORIGIN`. Migrasi berjalan saat API mulai, dalam transaksi dengan advisory lock. Web memakai `API_INTERNAL_URL` untuk akses Nest dan `WEB_ORIGIN` yang sama untuk mutasi. Tetapkan URL internal API saat build dan runtime. Jalankan `npm run start:web` di proses terpisah.

Compose menyediakan web, API, PostgreSQL, dan MinIO privat. Tetapkan `POSTGRES_PASSWORD`, `DATABASE_URL` (host `postgres`, database `postgres`), `MINIO_ROOT_USER`, dan `MINIO_ROOT_PASSWORD`, kemudian jalankan `docker compose up --build`. Origin web bawaan adalah `http://localhost:3000`.

## Kontrak Modul Bus

- Izin baca dan kelola terdaftar di database. API memeriksa digest sesi, masa berlaku, akun aktif, grant per role, dan pembatasan per akun pada setiap permintaan. Sesi baru akan diterbitkan oleh modul Auth. Tes membuat identitas sintetis di database disposable. Aplikasi tidak menyediakan penerbit sesi uji.
- `GET /api/buses?q=...` mencari lintas atribut. `POST /api/buses` hanya mewajibkan `no_polisi`. `PATCH /api/buses/:id` menerima subset atribut master. `DELETE /api/buses/:id` mengembalikan 204 saat berhasil atau 409 bila bus pernah dipakai.
- Modul pemakai mencatat UUID objek sumber, jenis penggunaan dan UUID bus ke `bus_usage` dalam transaksi yang sama dengan pembuatan referensinya. FK dan riwayat append-only mencegah hapus setelah pemindahan maupun pelepasan referensi. Audit master berdiri sendiri.
- Penulis Booking menyimpan pasangan `booking_id`, `bus_id` di `booking_bus_identity`. PostgreSQL membekukan identitas dari master dan mencatat pemakaian. Pembaca dokumen mengambil atribut snapshot beserta waktunya. Migrasi operator mempertahankan NULL untuk booking lama yang belum memiliki bukti operator historis.
- Kerangka menyediakan navigasi Bus, tema, pencarian Bus, lonceng, dan menu akun. Entri platform yang menunggu modul Auth ditampilkan dalam keadaan nonaktif.

## Pricing

Halaman `/branding/pricing` membaca versi aktif dan menerbitkan matriks harga melalui `/api/pricing/versions`. Tier duplikat untuk media, placement, dan durasi yang sama membatalkan seluruh publikasi. `POST /api/pricing/quote` menghitung nominal dan PPN di PostgreSQL serta mengembalikan nilai uang sebagai string desimal. Harga versi terbit dan audit publikasi dibekukan. Izin baca dan kelola tarif dapat diberikan terpisah.

## Tes

`npm run build:api` lalu `TEST_DATABASE_URL=... npm run test:bus` dan `TEST_DATABASE_URL=... npm run test:pricing` menjalankan SQL, API dan restart Nest. URL harus menuju PostgreSQL loopback dengan hak membuat database. Runner hanya menghapus database acak buatannya.

Untuk perbandingan Chromium, jalankan `FIMO_STABLE_DIR=/path/ke/checkout-stable TEST_DATABASE_URL=... npm run test:browser` sesudah kedua build. Runner memerlukan Python Playwright, Pillow, dan Chromium di workspace pengujian. Ia merender komponen dari SHA pinned dengan fixture lokal, menjalankan aplikasi rebuild dengan PostgreSQL sintetis, dan menulis hasil serta tangkapan layar ke direktori yang dicetak saat selesai.
