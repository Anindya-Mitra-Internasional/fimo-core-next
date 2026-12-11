# Monitor FIMO
Jalankan Compose ini di host pemantau yang dapat menjangkau URL privat FIMO.
Dari direktori ini jalankan `docker compose up -d`. Buka port loopback 3001 melalui akses admin privat. Buat akun pengelola pada kunjungan pertama.
Tambahkan monitor HTTP(s) untuk halaman login FIMO. Pilih pemeriksaan kata kunci yang benar-benar muncul pada halaman login agar respons galat dengan status 200 juga terdeteksi. Atur penerima notifikasi TI lalu uji gangguan dan pemulihan pada layanan percobaan.
Konfigurasi monitor dan kanal pengiriman tersimpan di volume kuma_data. Cadangkan volume saat layanan berhenti dan uji pemulihan di host terpisah.
