# Pengujian dan bukti verifikasi

## Pin dan batas eksekusi

Pengujian dokumentasi dijalankan 9 Desember 2026 pada tree `build/auth d3a088b0b853fe8760745999fc28fdab80c99f67`, bukan pada main atau branch docs. Worktree aplikasi bersih sebelum/sesudah pengujian. Tidak ada dependensi baru dipasang. Semua fixture merupakan data sintetis di PostgreSQL loopback dan bucket MinIO uji.

## Hasil yang dijalankan ulang

| Kelompok | Perintah | Hasil |
|---|---|---|
| Typecheck API dan web | `npm run typecheck` | PASS |
| Build Nest | `npm run build:api` | PASS |
| Build Next | `NEXT_TELEMETRY_DISABLED=1 npm run build:web` | PASS |
| Bus | `node --test tests/bus.test.mjs` | 15/15 |
| Pricing | `node --test tests/pricing.test.mjs` | 11/11 |
| Booking | `node --test tests/booking.test.mjs` | 36/36 |
| SPM | `node --test tests/spm.test.mjs` | 12/12 |
| Nota Dinas | `node --test tests/nota.test.mjs` | 9/9 |
| Klaim | `node --test tests/claim.test.mjs` | 11/11 |
| Auth/admin | `node --test tests/auth.test.mjs` | 13/13 |
| Platform/browser | `node --test tests/platform.test.mjs` | 5/5 |
| Pengambilan screenshot nyata | Chromium pada seluruh 36 route page.tsx | 36/36 respons akhir HTTP 200; satu redirect |

Tujuh suite SQL/API dijalankan dalam satu invokasi serial: **107/107, 0 gagal, 0 skip**. Suite platform: **5/5, 0 gagal, 0 skip**. Screenshot adalah bukti tampilan runtime, bukan tambahan 36 tes transaksi bisnis. Ringkasan non-sensitif tersedia di [VERIFICATION.json](VERIFICATION.json).

## Menjalankan tes

Siapkan environment privat untuk proses tes:

- TEST_DATABASE_URL: PostgreSQL pada loopback, akun berhak membuat database disposable.
- TEST_MINIO_ENDPOINT: endpoint MinIO lokal.
- MINIO_ACCESS_KEY dan MINIO_SECRET_KEY: kredensial sintetis MinIO uji.
- Untuk runner perbandingan stable: FIMO_STABLE_DIR menunjuk checkout stable pin dan EVIDENCE_DIR menunjuk folder hasil.
- Python Playwright, Chromium dan Pillow harus sudah tersedia; jangan memasang dependensi baru tanpa persetujuan.

```bash
npm run typecheck
npm run build:api
NEXT_TELEMETRY_DISABLED=1 npm run build:web

node --test --test-concurrency=1 \
  tests/bus.test.mjs tests/pricing.test.mjs tests/booking.test.mjs \
  tests/spm.test.mjs tests/nota.test.mjs tests/claim.test.mjs \
  tests/auth.test.mjs

node --test tests/platform.test.mjs
```

Variabel di atas harus diekspor sebelum menjalankan perintah. Auth mempunyai tes MinIO opsional yang akan skip jika TEST_MINIO_ENDPOINT tidak tersedia; hasil 13/13 yang dicatat di sini menggunakan MinIO dan tidak skip.

Runner membuat database acak sendiri lalu menghapusnya. Gunakan instance khusus tes, jangan database aplikasi/produksi. Jangan menjalankan dua runner browser bersamaan: keduanya menggunakan port API 3001; runner platform memakai web 14615, perbandingan stable memakai 14131/14132. Runner lain mempunyai port tetap di source masing-masing.

## Cakupan penting

- SQL/API: numeric dan pembulatan, snapshot immutable, bentrok booking, denda SPM, penomoran bersamaan, lifecycle FINAL/APPROVED, verifikasi dan pemisahan pelaku, izin, penyimpanan objek serta pembacaan setelah restart.
- Auth: bcrypt **sintetis**, first password change, 9 sesi/20 jam, batas 10 username/50 IP, Origin, logout/reset, admin, penonaktifan modul, restart API, upload TTD, bootstrap pertama.
- Platform: sembilan scope Agent, penolakan scope tanpa izin, Search/Workspace, delapan halaman platform, Photo Stamp tertanam, tema terang/gelap, reduced motion, login/admin/logout desktop dan mobile.

## Perbandingan stable yang tercatat sebelumnya

Tree memuat runner `tests/browser/run.mjs` dan sumber fixture. `VERIFICATION.md` pada pin kode mencatat 14/14 pemeriksaan geometri judul platform dan 8/8 kartu/judul Auth, pada dua viewport. Angka tersebut adalah **catatan verifikasi sebelumnya**, tidak dijalankan ulang dalam pekerjaan dokumentasi ini dan bukan audit semua piksel.

Contoh perintah, setelah build dan environment disiapkan:

```bash
node tests/browser/run.mjs --auth-only
node tests/browser/run.mjs --platform-only
npm run test:browser
```

Stable harus dipin ke `a07373c52568aa878d426fcf0f459cf0860e7a18`; backend reference diganti fixture sintetis khusus tes presentasi. Screenshot dokumentasi berbeda: seluruhnya berasal dari aplikasi rebuild dengan backend nyata.

## Yang belum dibuktikan

- Seluruh halaman identik secara piksel dan semua kombinasi permission/viewport.
- Beban, penetrasi, high availability, failover dan restore produksi menyeluruh.
- Per-IP login yang benar setelah tambahan proxy publik; API saat ini membaca IP socket.
- Tailscale, TLS publik atau domain production.
- Bridge percakapan bebas Agent.
- Hash/password produksi tidak digunakan atau diekspor oleh pekerjaan ini. Bukti eksternal bukan pengganti tes sintetis yang dicatat di sini.

Build dan test PASS tidak otomatis berarti Muse telah menerima rilis. Main, tag rilis dan deployment produksi tetap di luar tindakan agen dokumentasi.

