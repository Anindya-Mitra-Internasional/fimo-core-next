# Deployment staging dan rencana produksi

Rujukan kode: `build/auth d3a088b0b853fe8760745999fc28fdab80c99f67`. Dokumen ini tidak menyatakan kode sudah di main atau deployment produksi telah disetujui.

## Status staging

Instabox `fimo-tj-app` digunakan sebagai sandbox. Verifikasi sesi sebelumnya mencatat Next, Nest, PostgreSQL dan MinIO berjalan melalui Docker Compose pada SHA rujukan; 30 route autentikasi native terbaca sebelum dan sesudah restart API/web. Itu catatan pengujian, **bukan jaminan uptime saat dokumen dibaca**. Sumber laporan historis adalah checkpoint kerja 9 Desember 2026; pengujian dokumentasi ini menggunakan lingkungan lokal sintetis.

Akses yang telah dipasang adalah browser **di dalam VPS**, `http://localhost:3000/login`. Host dan database bukan sumber data produksi untuk screenshot dokumentasi. Repository menyediakan compose.yaml; wrapper deploy khusus Instabox, launcher desktop dan kredensial awal berada di lingkungan staging, tidak ada dalam tree aplikasi. Jangan menganggap clone repo merekonstruksi wrapper tersebut.

Sebelum deployment: pastikan SHA lokal sama dengan remote, jalankan build/tes, siapkan snapshot/backup sintetis yang sesuai lingkungan, pertahankan volume, jalankan migrasi melalui startup API, lalu verifikasi route dan restart/readback. Migrasi baru dapat membuat rollback image saja tidak cukup; evaluasi kompatibilitas schema sebelum rollback. Jangan menghapus volume untuk memperbaiki masalah aplikasi.

## Instabox melalui REST resmi

Semua operasi Instabox menggunakan curl, base `https://api.instabox.sh`, header X-API-Key dari environment `INSTABOX_API_KEY`; jangan print nilai key atau mengikuti redirect. Baca `GET /v1/me`, `GET /v1/machines` dan status target sebelum perubahan. Akun terpisah harus dipilih sesuai otorisasi owner.

Lifecycle memakai ID machine, header Idempotency-Key, kemudian poll operation dan baca ulang status. Exec memakai `POST /v1/machines/{id}/exec`, tanpa Idempotency-Key. Error 401 tidak di-retry buta; 409 menunggu operation; 429 berhenti. Jangan membuat/menghapus mesin atau snapshot maupun mengubah konfigurasi tanpa otorisasi eksplisit. Run limit dan idle suspend berarti sandbox dapat mati; bukan target layanan produksi tanpa pengaturan operasional tambahan.

## Tailscale — rencana, belum terpasang dalam tree

Tidak ditemukan service Compose, konfigurasi ACL, auth key atau script Tailscale pada pin kode. Karena itu **akses melalui Tailscale belum dinyatakan tersedia**.

Rencana yang memerlukan persetujuan dan konfigurasi tersendiri: daftarkan host sandbox ke tailnet milik organisasi, batasi akses berdasarkan identitas/ACL, dan sediakan proxy privat menuju web loopback. Pertahankan PostgreSQL/MinIO/API tidak terekspos publik. Uji koneksi dari perangkat berizin dan penolakan perangkat tanpa izin. Jangan menaruh auth key dalam repo. Dokumentasi ini tidak memasang dependensi maupun mengaktifkan jaringan baru.

## HTTPS dan target produksi

HTTPS publik, domain, sertifikat dan trusted ingress belum dikonfigurasi dalam tree. Origin HTTPS akan mengaktifkan Secure cookie, tetapi tidak dengan sendirinya menyediakan TLS. Penanganan IP login di balik proxy harus diuji agar pembatasan per-IP tidak memperlakukan seluruh pengguna sebagai satu proxy bersama.

Instabox tetap sandbox awal. Target produksi adalah VPS premium atau server kantor setelah keputusan owner tentang domain, jaringan, kapasitas, backup, pemulihan, pemantauan dan operator penanggung jawab. Sebelum promosi perlu penerimaan bisnis/UI, pengujian keamanan dan beban, pengujian restore PostgreSQL **bersama** objek/version MinIO, rotasi kredensial, kebijakan audit serta rencana pemulihan yang teruji. Semua pengujian persiapan tetap memakai data sintetis.
