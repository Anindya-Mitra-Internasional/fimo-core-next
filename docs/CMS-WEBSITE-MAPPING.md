# CMS Website Trans Jogja

Sumber konten [garulangit/transjogja-main-website](https://github.com/garulangit/transjogja-main-website/tree/dde5c3a956dd67638f26f671fc418286a8cac601) pada `dde5c3a956dd67638f26f671fc418286a8cac601`. Basis FIMO `87e8acc8b16f11b9d745455c01a8ca4231e0887f`. Dokumen ini merupakan rancangan implementasi. Tidak ada perubahan di repo website, koneksi ke staging, penerbitan konten atau deploy pada tahap pemetaan.

## Batas layanan

Staf mengelola draf di FIMO. Situs React dan Vite pada transjogja.anindya.co.id membaca salinan publik saat build. Pengunjung tidak membutuhkan akun FIMO. Hanya rute API publik yang boleh diteruskan oleh gateway. Data bus internal, klaim, akun, log, kunci penyimpanan dan URL hook tidak ikut dalam salinan. Admin tetap mengatur DNS, gateway, Cloudflare dan rilis.

## Inventaris pada pin website

Semua jalur di tabel ini relatif terhadap akar repo website. Urutan, ID, teks biasa, ejaan dan nilai kosong asli dipertahankan. Label tombol aplikasi, CSS dan kode interaksi tetap milik tampilan website.

| Sumber | Isi dan jenis | Tujuan editor |
|---|---|---|
| index.html | judul SEO, deskripsi, bahasa Indonesia, ikon mark.svg | Konten → Pengaturan Situs |
| main.jsx, Header | navigasi beranda, layanan, jalur, berita, komersial, tentang dan tautan peta | Pengaturan Situs untuk label dan tujuan lokal |
| Scenery.jsx | judul beranda, jam, tombol tarif dan aplikasi, halte dekat Tugu p2-471, jalur transit turunan | Halaman → Beranda dan Pengaturan Situs |
| main.jsx, bagian tentang | profil PT AMI, sejarah 2012, 2019, 2020–2022, 2023, 2024, visi dan misi | Halaman → Profil, Sejarah, Visi Misi |
| service.js, news dan ServiceInfo.jsx, News | 3 artikel berurutan, 2 bertanggal dan satu berita QRIS Tap tanpa tanggal, poster dan alt, pesan kosong dan Instagram | Berita & Event |
| Commercial.jsx, campaigns | penawaran kerja sama, CTA permintaan proposal, tiga contoh branding dengan deskripsi | Halaman → Komersial dan Galeri & Media |
| ServiceInfo.jsx, Services, Subscriptions, TravelPass, Rules | petunjuk transit, tiket anak, pembayaran, pembelian kartu, JTP, barang dan larangan, catatan tarif listrik | Halaman → Panduan layanan, data angka di Tarif & Kartu |
| service.js | jam 05.30–20.30 WIB, transit 90 menit, ambang anak 3 tahun atau 90 cm, bagasi 50 × 30 × 80 cm | Pengaturan Situs dan Tarif & Kartu |
| service.js, fares, cards, salesStops, passDurations | 5 tarif, 4 kartu turunan, 7 nama lokasi pembelian, 4 durasi pass | Rute & Tarif → Tarif & Kartu |
| ServiceInfo.jsx, Application, Help, Footer dan service.js, links, officeAddress | aplikasi, bantuan, barang tertinggal, WhatsApp, SMS, email pengaduan, telepon dan email kantor, Play Store, App Store, Instagram, situs Trans Jogja, PT AMI, alamat dan hak cipta | Halaman dan Pengaturan Situs |
| routes.js, services dan Journey.jsx | legenda 20 jalur, asal, tujuan, selang waktu, warna, kontras teks, petunjuk pencarian dan perpindahan | Rute & Tarif → Rute & Halte, Halaman untuk petunjuk |
| network.js, points | 519 titik, 517 koordinat, atribut transfer, ID internal p2-… | Rute & Halte |
| sequences.js, sequences | arah dan 994 posisi halte berurutan dalam 20 putaran, termasuk pengulangan | Rute & Halte |
| trial.js dan ServiceInfo.jsx, Trial | arsip L2 Giwangan–Imogiri, 21 titik dua arah, 16 November–16 Desember 2026, 05.30–20.30, gratis, catatan masa uji | Rute & Halte → Arsip L2 dan Halaman |
| public/media/{bus,peta,biru,hijau,putih,run25,run26,qris}.webp | 2 foto profil, 3 kampanye, 3 berita | Galeri & Media |
| public/cards/{reguler,pelajar,lansia,disabilitas}.png | gambar kartu sesuai ID asli | Galeri & Media, ditautkan ke kartu |
| public/peta-jaringan.pdf, public/uji-coba-l2.pdf | peta aktif dan arsip, pertahankan atribusi | Galeri & Media |
| public/{mark,merapi,panorama,coach}.svg, public/fonts, Icons.jsx, BrandIcon.jsx | merek, lanskap, bus, font dan ikon beserta atribusi | Referensi aset statis, tidak mengunggah SVG aktif lewat CMS |
| style.css, service.css, scene.css, dropdown.css, main.jsx | tema, navigasi, animasi dan interaksi | Tetap dikelola di kode website |
| docs/KONTEN.md, routes.test.js, README.md | petunjuk pemeliharaan, atribusi dan tolok ukur | Acuan verifikasi, tidak terbit sebagai konten |

Data jaringan diadaptasi dari [Transport for Yogyakarta](https://s.id/TransitMapYK) edisi 1 November 2026, CC BY-SA. Atribusi dan lisensi ikut pada data publik. ID mengikuti indeks peta, bukan kode operasional. Urutan hasil transkripsi masih perlu dikonfirmasi operator sesuai catatan sumber.

## Model draf

Setiap entitas memiliki jenis, ID tetap, posisi dan isi terstruktur. Waktu, aktor, revisi dan audit bersifat internal. API menyaring kolom dengan skema ketat per jenis. Nilai kosong yang bermakna tidak dikonversi ke nol.

| Jenis | Data |
|---|---|
| Berita atau event | ID, judul, isi teks multiline, tanggal ISO opsional, tipe, referensi gambar dan alt |
| Halaman | ID bagian, judul, isi teks biasa berurutan dengan baris baru. Pertahankan paragraf dan daftar tanpa evaluasi HTML atau JSX |
| Situs | judul, deskripsi, jam, alamat, navigasi, label kontak dan tautan terpilih. Tujuan HTTPS, mailto, tel, sms atau anchor internal yang valid |
| Media | ID, judul, alt, tipe, jalur aset website lama atau ID berkas terkelola privat. File pengganti memiliki identitas baru. Dilarang mengirim object key, jalur internal atau URL bertanda tangan ke snapshot |
| Halte | id, name, lat dan lon berpasangan, transfer boolean |
| Jalur | id, origin, destination, minutes, color, darkLabel, direction dan daftar ID halte terurut. Pencarian, tautan peta dan koneksi transit dihitung dari ID |
| Arsip L2 | nama, pasangan koordinat ke Imogiri dan ke Giwangan, urutan dan keterangan periode. Tidak digabung ke jaringan aktif |
| Tarif | id, type, regular, electric nullable, note opsional dan kartu opsional dengan id, name, holder, price, balance. Ongkos kartu mengikuti regular |
| Ketentuan tarif | transitMinutes, childTicket, baggageSize, salesStops dan passDurations. Nama titik penjualan dipertahankan sesuai sumber |
| Publikasi | versi naik monoton, waktu terbit, data publik terpilih, revisi asal, referensi versi rollback, status pemicu build terpisah |
| Statistik | tanggal Asia/Jakarta, jenis event, fitur dari daftar tetap, jumlah. Tidak ada rekaman individual |

## Validasi sebelum terbit

1. Periksa tipe, referensi, ID stabil dan unik, urutan serta nama terisi. Draf boleh belum lengkap. Tampilkan kesalahan dengan nama jalur, posisi dan halte bermasalah.
2. Setiap jalur aktif punya asal, tujuan, arah, selang menit bulat positif, warna #RRGGBB dan putaran tertutup dengan sedikitnya dua halte berbeda. Semua ID harus ada. Pengulangan di perjalanan sah. Seluruh titik aktif terpakai. Jangan gabungkan titik berdasar nama.
3. Koordinat lintang −90 sampai 90 dan bujur −180 sampai 180, keduanya terisi atau kosong bersama. p2-537 Ombudsman Gejayan dan p2-538 Makam Santren sengaja tanpa koordinat. Hilangkan tautan peta saat kosong. Titik p2-471 beranda harus tetap valid.
4. Tarif dan harga kartu dalam rupiah bulat nonnegatif. Bedakan gratis dan belum tersedia. Tolak ID kartu ganda, saldo melebihi harga, tarif tidak valid, gambar tidak dikenal dan identitas tarif ganda. Cek tarif dan ketentuan sebagai satu kelompok. Perubahan angka di luar tarif juga membutuhkan pemeriksaan penerbit yang sesuai.
5. Tolak referensi media putus, tautan tidak aman, isi di luar skema dan publikasi kosong yang menghilangkan jaringan atau tarif. Pemeriksaan akhir di server ketika transaksi memegang kunci revisi.

## Alur editorial dan penerbitan

- Ringkasan menyajikan statistik harian, status draf dan versi aktif. Konten memiliki tab Berita & Event, Halaman, Galeri & Media, Pengaturan Situs. Rute & Tarif memiliki tab Rute & Halte dan Tarif & Kartu. Publikasi menampilkan draf, pratinjau, histori dan rollback.
- cms.view membaca admin. cms.edit mengelola draf. cms.publish menerbitkan editorial. Perubahan jalur, halte, arsip, tarif dan ketentuan juga memerlukan cms.transport.publish. Periksa perubahan terhadap versi aktif di server termasuk penghapusan, publikasi awal dan rollback. Aktifkan izin melalui registry FIMO tanpa mengubah peran lama secara umum.
- Simpan perubahan dan audit dalam transaksi. Tolak revisi usang dengan HTTP 409. Pratinjau admin memakai proyeksi publik yang sama dengan terbit dan menampilkan semua kesalahan. API publik tidak menerima parameter draft.
- Saat terbit, kunci revisi, validasi ulang, periksa izin, simpan snapshot immutable dan audit. Hanya versi terakhir yang terlihat publik. Jangan mengirim draf melalui CDN. Rollback menyalin versi terdahulu ke versi baru, menjaga histori termasuk berkas lama. Tampilkan dampaknya terhadap draf.
- Setelah commit, pemicu rebuild Cloudflare opsional memakai CMS_CLOUDFLARE_DEPLOY_HOOK dari konfigurasi server. URL rahasia tidak pernah masuk formulir, log, audit atau respons. Tanpa konfigurasi, lewati pemicu. Kegagalan build tidak membatalkan histori. Penerimaan hook tidak menjamin build sukses. Website tetap menyajikan build sukses sebelumnya sampai admin mengaktifkan integrasi.

## Kontrak publik yang direncanakan

- GET /api/public/cms/snapshot mengembalikan JSON berisi schemaVersion, version, publishedAt dan data per jenis. HTTP 404 sebelum publikasi pertama. Tanpa autentikasi, hanya kolom publik. Website membaca saat build dan menolak versi skema yang belum didukung.
- GET /api/public/cms/media/:id membaca berkas CMS yang ada di snapshot terbit. Berkas draf dan berkas modul lain tidak dapat diambil. Aset bawaan tetap memakai jalur origin website.
- POST /api/public/cms/events adalah satu-satunya penerima statistik, tidak mengubah konten. Jenis visit, feature_click dan route_search. Dimensi fitur tetap misalnya home, routes, fares, cards, news, app, help, commercial dan map. Pencarian mengirim hitungan saja. Jangan mengirim kata kunci, lokasi, akun, cookie, IP, user agent, referrer atau URL bebas.
- Tanggal event berasal dari jam server WIB. Penambahan penghitung menggunakan upsert atomik. Statistik mengukur aktivitas, bukan pengunjung unik. Batasi ukuran, laju dan origin di integrasi publik. Jangan aktifkan akses lintas origin pada API admin. Pastikan proxy tidak merekam IP mentah pada jalur event.

## Seed dan verifikasi

1. Gunakan berkas pada SHA website di atas secara offline. Ambil salinan nilai data JS, pisahkan teks editorial dari JSX, pertahankan urutan dan aset. Seed hanya pada draf kosong, atomik, tidak menimpa suntingan atau menerbitkan otomatis.
2. Bandingkan isi per ID dan urutan terhadap sumber. Tolok ukur awal adalah 3 berita, 20 jalur aktif, 519 halte unik, 517 dengan koordinat, 994 posisi terurut, 21 titik arsip L2, 5 tarif, 4 kartu, 7 lokasi pembelian dan 4 durasi pass. Jumlah ini bukan batas penambahan konten.
3. Uji p2-473 pada 1A memiliki delapan tujuan transit lain termasuk jalur 8. Cek 20 putaran tertutup. Cek 2 artikel bertanggal dan 1 tanpa tanggal. Cek gambar kartu dan berita di build website.
4. Verifikasi tunai 3500/null, nontunai 2700/2700, pelajar 500/500, lansia 2000/2000, disabilitas 2000/2000. Kartu reguler 50000 dan saldo 50000. Tiga kartu khusus 30000 dan saldo 20000.
5. Uji draft tidak terlihat, konflik revisi, hak penerbitan sensitif, rollback, statistik tanpa identitas, file privat dan kegagalan hook memakai fixture sintetis. Integrasi website, rahasia Cloudflare dan deploy tetap pekerjaan admin.

## Verifikasi salinan awal

Gunakan checkout website tepercaya pada pin di atas. Jalankan dari akar FIMO dengan Node versi proyek.

```sh
git -C ../transjogja-main-website rev-parse HEAD
npm run build:api
node scripts/cms-seed.mjs ../transjogja-main-website --check
```

Pemeriksa membandingkan seluruh SQL hasil generator dengan migrasi 0023, termasuk posisi, teks, ID dan nilai. Opsi tanpa `--check` menulis ulang SQL untuk pengembangan. Ekstraksi teks JSX mengikuti baris di pin ini. Jika sumber berubah, tinjau kembali baris tersebut. Angka kebijakan yang juga disebut di paragraf bebas perlu diperiksa editor saat kebijakan berubah. Migrasi hanya mengisi draf awal kosong pada revisi 0. Tidak ada penerbitan otomatis. Referensi aset relatif tetap membutuhkan folder public website asli saat build.
