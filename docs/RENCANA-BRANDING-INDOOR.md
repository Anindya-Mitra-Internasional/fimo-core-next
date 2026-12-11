# Rencana booking branding interior bus Trans Jogja

Usulan v1 untuk dibahas staf Operasional dan Keuangan. Basis kode FIMO Core Next 5b20e18. Sumber tarif adalah PDF “revBranding Interior TJdocx_261209_223435”, halaman 1. Halaman 2–6 menunjukkan lokasi kelima media. Bagian “Branding Aplikasi Trans Jogja” menjual ruang digital tanpa bus dan berada di luar rencana interior.

## Alur staf

Di Tambah Branding, isi klien dan periode, lalu pilih **Area iklan** (Outdoor atau Indoor), **Media**, dan **Bus**. Tampilkan hasil ketersediaan untuk kombinasi itu. Gunakan pilihan awal Outdoor untuk menjaga alur lama. Untuk Indoor, tampilkan nama fisik media, isi paket, tarif total termasuk PPN, dan status mockup. Gunakan satu referensi transaksi dengan beberapa baris penempatan bila satu pesanan mencakup beberapa bus atau media. Setiap baris merangkum bus, area, media, periode dan harga. Satu bus bisa muncul beberapa kali dengan media berbeda. Area menjadi pilihan saat menambah baris, sehingga klien yang membeli indoor dan outdoor sekaligus cukup menerima satu referensi.

Misal pada 1A-114 ada booking aktif **Akrilik Tengah** tanggal 1–31 Januari. Pada 31 Januari slot itu masih terpakai. Outdoor atau Handgrip tetap bisa dipesan pada periode yang sama bila masing-masing tersedia. Akrilik Tengah di bus lain juga tetap tersedia. Di 1A-114 slot itu bisa dipesan kembali mulai 1 Februari. Tampilkan nama media dalam pesan bentrok agar staf tahu pilihan lain di bus yang sama. “Indoor C” dari contoh owner belum punya padanan resmi di PDF.

## Inventaris dan tarif usulan

Harga berikut dalam rupiah per paket untuk seluruh durasi. Usulan inventaris awal adalah satu paket per jenis media per bus yang memang memiliki media tersebut.

| Media | Satu paket | 1 bulan | 3 bulan | 6 bulan | 12 bulan |
|---|---|---:|---:|---:|---:|
| Handgrip | 20 handgrip | 2.500.000 | 6.045.000* | 12.090.000 | 24.180.000 |
| Cover Kursi | 20 cover kursi | 4.000.000 | 9.672.000 | 19.344.000 | 38.688.000 |
| Akrilik Tengah | 1 ruang di tengah bus | 2.000.000 | 4.836.000 | 9.672.000 | 19.344.000 |
| Akrilik Belakang Pengemudi | 1 ruang di belakang pengemudi | 2.000.000 | 4.836.000 | 9.672.000 | 19.344.000 |
| Ceiling Panel | 1 paket area plafon, ukuran belum disebut | 7.000.000 | 16.926.000 | 33.852.000 | 67.704.000 |

*Draf mencetak “Rp6.045.000.00”. Pembacaan Rp6.045.000 perlu persetujuan sebelum publikasi. Seluruh tarif berstatus draf dan sudah termasuk PPN. Sewa mencakup ruang iklan. Penyewa menanggung produksi, perizinan, pemasangan, perawatan, pencopotan dan biaya terkait. Penyewa wajib menyerahkan mockup kepada PT AMI; penggantian materi yang menyimpang ditanggung penyewa. Usulan alur: izinkan draf penawaran sebelum lampiran lengkap, kaitkan versi mockup ke baris yang dicakup, lalu periksa kesesuaiannya sebelum pemasangan. Tahap persetujuan perlu disepakati operasional.

## Aturan benturan yang diusulkan

Satu unit yang diperiksa adalah UUID bus dan slot inventaris selama tanggal beririsan, termasuk kedua tanggal batas. Nama 1A-114 hanya untuk tampilan. Outdoor Full Body, Side Body dan Back Body berbagi satu slot outdoor agar aturan lama tetap berlaku. Kelima media indoor masing-masing punya slot sendiri. Dengan asumsi paket utuh, 20 handgrip dipesan sekaligus; dua pelanggan tidak dapat membagi satu paket pada periode sama.

| Booking lama dan booking baru, bus serta periode sama | Hasil usulan |
|---|---|
| Outdoor + Outdoor, termasuk placement berbeda | Tolak |
| Outdoor + Indoor, kedua arah | Boleh |
| Indoor + Indoor dengan media sama | Tolak |
| Indoor + Indoor dengan media berbeda | Boleh bila kedua media tersedia dan secara fisik bisa dipakai bersamaan |

Pertahankan perlakuan status BOOKING, PROSES, BERJALAN, SELESAI serta periode kedaluwarsa dari trigger yang ada. Bila dua petugas menyimpan slot yang sama bersamaan, database menentukan hasil akhir, walaupun layar keduanya sempat menampilkan “tersedia”. Setiap perubahan bus, media, periode, atau pengaktifan kembali harus diperiksa ulang. Saat mengedit, abaikan hanya baris yang sedang diedit.

## Peta perubahan dan urutan pengerjaan

1. **Inventaris dan histori.** Tetapkan kode media stabil dan daftar media yang tersedia per UUID bus. Beri semua booking lama area Outdoor dan pertahankan placement, referensi, harga, serta snapshot lama. Tambahkan migrasi baru setelah 0012 dan daftarkan pada runner. Skema sekarang membatasi placement ke tiga nilai outdoor, sementara grup terikat klien, brand dan periode. Rujukan: db/migrations/0004_booking.sql:19–38 dan api/src/db.ts:17–27.
2. **Ketersediaan dan transaksi.** Perluas fungsi overlap serta trigger agar membandingkan slot. Sertakan perubahan media dalam pemicu, pertahankan lock bus terurut pada create/edit, dan gunakan aturan yang sama di endpoint available. Ganti penolakan bus ganda di grup menjadi penolakan slot ganda. Cakup create, tambah ke grup, pindah bus/slot, dan perubahan status. Rujukan: db/migrations/0004_booking.sql:55–82 dan api/src/booking.ts:14–24,48–60,130–146,172.
3. **Harga.** Publikasikan tarif indoor per media dan durasi dalam versi pricelist. Untuk v1, tawarkan 1/3/6/12 bulan; tahan quote periode lain untuk konfirmasi, karena PDF belum menentukan tarifnya. Cocokkan pilihan durasi dengan tanggal kontrak sebelum simpan. Mesin lama dapat mengalikan tarif bulanan dan menambahkan PPN. Untuk indoor, gunakan nilai bruto PDF sebagai total akhir. Turunkan DPP dan PPN dengan aturan pembulatan yang disetujui Keuangan sehingga keduanya menjumlah ke bruto. Simpan versi, media, durasi, bruto, DPP, PPN dan rincian paket pada snapshot. Saat menambah bus, jangan mewarisi harga media lain dari grup. Rujukan: db/migrations/0003_pricing.sql:79–92, db/migrations/0004_booking.sql:8–15,116–130 dan api/src/booking.ts:135–146.
4. **Form dan keluaran.** Ubah BusPicker yang kini menyimpan satu placement per bus dan mengawali dengan FULL_BODY. Perbarui form buat/edit/tambah bus, filter ketersediaan, serta pesan konflik. Tampilkan media dan isi paket di penawaran, konfirmasi, Nota, alokasi, kanban, rekap dan pendapatan. Hitung armada unik terpisah dari jumlah slot terjual. Satu bus dengan dua slot menyumbang dua baris pendapatan, tetapi satu unit armada. Pastikan override grup, ekspor dan impor ke Klaim menghitung setiap baris sekali. Rujukan: web/components/BusPicker.tsx:38–41,72–74, web/app/branding/bookings/actions.ts:17–25 dan api/src/booking.ts:212–227.
5. **Uji penerimaan pada data sintetis.** Jalankan seluruh pasangan pada matriks, termasuk booking yang hanya bersinggungan satu tanggal, slot di bus lain, status selesai, edit ke slot terisi, dua simpan serentak dan penambahan media kedua dalam grup yang sama. Coba satu bus tanpa media tersebut. Cocokkan semua 20 sel tarif dan satu Nota multi-slot; misalnya Akrilik Tengah + Akrilik Belakang Pengemudi selama tiga bulan menghasilkan bruto Rp9.672.000. Uji pencetakan ulang Nota lama, quote outdoor sebelum/sesudah migrasi, dan pengisian mockup sampai staf siap memasang.

## Keputusan yang dibutuhkan sebelum implementasi

- Operasional mengonfirmasi arti kode A/B/C bila kode itu dipakai staf, paket dijual utuh atau per unit, daftar bus yang mendukung tiap media, dan kemungkinan dua media fisik saling menutup.
- Keuangan mengesahkan draf harga, perlakuan durasi di luar daftar, pembulatan pajak, serta pemberlakuan override atau negosiasi untuk indoor.
- PIC pemasangan menetapkan kapan mockup harus tersedia, siapa yang memeriksa, dan apakah satu desain boleh dipakai pada beberapa bus dalam pesanan.
