# Aturan kerja agen FIMO Core Next

## Sumber kebenaran dan ruang lingkup

Baca README, inventaris, arsitektur, changelog dan keputusan owner sebelum bekerja. Instruksi owner terbaru mengalahkan dokumen historis. Jangan menyatakan fitur tersedia tanpa bukti file, route, atau hasil eksekusi yang dapat diperiksa.

Repository `garulangit/fimo-core-next` wajib tetap PRIVATE. Main tidak boleh diperbarui langsung oleh agen. Hanya Muse yang melakukan merge setelah verifikasi.

## Branch, commit dan push

1. Gunakan satu branch `build/<modul>` per modul.
2. Pertahankan rantai yang sudah dipush: Bus → Pricing → Booking → SPM → Nota → Klaim → Auth. Jangan rewrite, force-push atau menghapus branch tersebut.
3. Basis baru mengikuti main yang telah memuat prasyarat atau keputusan eksplisit owner. Jangan menganggap modul sudah ada di main.
4. Selesaikan migration, API, halaman, tes live dan restart proof sesuai cakupan; jalankan typecheck serta kedua build sebelum push modul.
5. Push per modul, lalu cocokkan SHA lokal dengan `git ls-remote`. Laporkan SHA lengkap, file yang berubah, jumlah tes lulus/total dan batas verifikasi.
6. `docs/v1-release` berasal dari `977549f8e6310a2a5237555319e216079a467644`, hanya dokumen, manifest dan screenshot. Muse merge branch ini terakhir.
7. Jangan mengubah atau membawa empat draf lokal lama `parity/phase-b` ke jalur rebuild tanpa keputusan owner baru.

## Data, keamanan dan dependensi

- Seluruh data tes harus sintetis dalam lingkungan terisolasi. Dilarang memakai data produksi, backup, dump, password/hash asli, atau token akun nyata untuk pengujian.
- Jangan commit kredensial, cookie, token sesi, berkas environment, log mentah sensitif, hasil build, atau node_modules.
- Screenshot harus berasal dari aplikasi berjalan; jangan gunakan mockup atau gambar generatif. Jangan menampilkan kredensial atau data nyata.
- Stack terkunci: Next.js, React, NestJS, Drizzle, Zod, PostgreSQL native, MinIO, Docker Compose. Tidak menggunakan Supabase, Workers, Prisma atau Better Auth.
- lucide-react dan pdf-lib telah disetujui. Dependensi baru lainnya memerlukan persetujuan eksplisit owner. Jangan menjalankan pembaruan dependensi otomatis.
- Nama operator ketiga harus **Vendor Outsourcing SDM**; jangan memperkenalkan kembali nama vendor lama.
- Operasi Instabox hanya melalui REST resmi dengan curl, tanpa mengikuti redirect. Kunci dibaca dari environment dan tidak boleh ditampilkan. Verifikasi akun dan mesin sebelum perubahan; baca ulang hasil setelah perubahan. Jangan mengubah konfigurasi/infrastruktur di luar otorisasi.

## Aturan implementasi

Uang memakai PostgreSQL numeric; PPN 11%, profit 7%. Bus mempunyai satu master UUID; snapshot identitas historis termasuk operator tidak ikut berubah saat master berubah. Permission merupakan registry data, default OFF kecuali superadmin; hak efektif mengikuti role, pembatasan akun dan status modul. OP-006 dengan durasi NULL atau kurang dari 180 menit adalah klarifikasi. Dokumen FINAL dan klaim APPROVED dibekukan. Pengaju, verifikator dan penyetuju mengikuti pemisahan peran yang telah diputuskan owner.

Jangan mengedit migrasi yang sudah dipush untuk perubahan baru; tambahkan migrasi berikutnya. Mutasi dan audit yang terkait harus atomik. UI mengikuti stable pin yang tercatat, dengan perubahan eksplisit dari owner.

## Konflik dan laporan

Jika sumber stable, plan atau instruksi baru saling bertentangan dan belum ada keputusan owner, **STOP pekerjaan terkait**, kutip kedua sumber dan laporkan. Jangan memilih diam-diam. Tetap boleh menginventarisasi bukti yang tidak mengubah data.

Laporkan temuan dan kegagalan secara jujur. Build bukan tes live; screenshot bukan bukti seluruh alur. Setelah hasil yang diminta dilaporkan, berhenti dan tunggu. Jangan merge ke main.
