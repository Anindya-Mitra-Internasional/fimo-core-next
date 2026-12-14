---
name: fimo-ux-audit
description: Audit alur kerja staf FIMO Core Next, tinjau formulir, navigasi dan laporan dengan data sintetis, lalu verifikasi perubahan UX di desktop dan HP.
---

# Audit UX FIMO

1. Baca AGENT.md dan tentukan branch, SHA, tugas staf, izin efektif dan keluaran yang diharapkan. Pelajari alur dari tautan masuk sampai hasil tersimpan. Pakai DB lokal sintetis dan akun dengan izin penuh serta terbatas.
2. Inventarisasi route dengan `rg --files web/app -g page.tsx`. Bedakan redirect, halaman dinamis, dialog dan aplikasi di iframe. Catat temuan kode dan bukti visual secara terpisah.
3. Jalankan [cek alur](references/usability-checklist.md), [tabel operasional](references/enterprise-ux.md), [form](references/form-validation.md), [layar](references/responsive-design.md) dan [aksesibilitas](references/accessibility.md). Tandai risiko berdasarkan akibat bagi staf.
4. Sebelum implementasi, simpan tangkapan halaman lokal dengan data sintetis. Gunakan tema FIMO dan komponen yang ada. Prioritaskan penghilangan pekerjaan berulang dan salah pilih. Pertahankan aturan API, nominal, izin, sesi dan snapshot.
5. Uji ulang dengan data, ukuran dan tema yang sama, termasuk muat ulang dan penolakan. Jalankan kedua build, typecheck, suite SQL/API dan tes browser terkait sesuai AGENT.md.
6. Laporkan route, langkah reproduksi, dampak, file, hasil uji dan keterbatasan. Lampirkan render asli sebelum dan sesudah tanpa cookie, rahasia atau data staf. Jangan memberi skor kepuasan tanpa riset pengguna.
