# Dashboard operasional

Dashboard mengambil agenda untuk rentang yang sedang ditampilkan. Akun memerlukan izin dashboard serta izin modul sumber. Tanggal kejadian dipakai untuk SPM, tanggal pencatatan untuk denda, tanggal pengajuan dan verifikasi untuk klaim subsidi, serta tanggal tanda tangan untuk Nota Dinas. Laporan klaim branding muncul pada tanggal penyimpanan dengan keterangan bulan laporan. Jadwal branding memakai periode REF, termasuk App.
Grafik pendapatan tahun berjalan membaca rekap bulanan yang sama dengan halaman pendapatan. Klik batang untuk membuka rincian bulan terkait. Admin dapat menggambar TTD di halaman pengguna melalui alur simpan PNG yang sudah ada.

![Kalender desktop dengan data sintetis](screenshots/kalender-dashboard.png)

## Konfigurasi opsional

- Monitor TI menggunakan [Compose Uptime Kuma](../infra/uptime-kuma/README.md) pada host terpisah.
- Untuk menghitung pemakaian filter dan klik agenda, isi UMAMI_ENDPOINT dengan URL HTTPS endpoint /api/send milik instalasi Umami dan UMAMI_WEBSITE_ID dengan ID website FIMO. Pastikan endpoint dapat dijangkau browser dan menerima origin FIMO. Uji kedua kejadian di Umami. Konfigurasi kosong menonaktifkan pengiriman. Payload aplikasi hanya memuat nama kejadian, hostname, path dashboard dan ID website.
- Leaflet menunggu sumber geometri rute. Pencarian dokumen pgvector menunggu kumpulan dokumen contoh berizin, ekstraksi teks dan keputusan model embedding.
