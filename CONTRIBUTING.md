# Contributing — FIMO Core Next

Repo ini **private** dan dikerjakan oleh tim kecil (Muse sebagai lead/integrator, Codex sebagai kontributor kode, dan agen lain atas penugasan). Aturan di bawah mengikat semua kontributor, manusia maupun agen. Bila ragu, tanyakan dulu — jangan menebak.

## Cara berkontribusi

1. **Mulai dari penugasan, bukan dari ide sendiri.** Setiap pekerjaan berangkat dari spesifikasi Muse/owner. Analisa dulu, tanyakan hal ambigu, tunggu GAS eksplisit yang menyebut ruang lingkup, baru bangun.
2. **Satu branch per tugas**, dari basis yang relevan (`main` atau HEAD staging live). Skema branch:

   | Branch | Pemilik |
   |---|---|
   | `muse/fhebry14` | Muse |
   | `codex/andhikafbry` | Codex A |
   | `codex/it.transjogja` | Codex B |
   | `codex/it.tji` | Codex (akun ketiga) |

   Jangan memakai ZIP snapshot sebagai basis kerja. Jangan memakai `main` lama sebagai basis bila branch staging terakhir belum merge.
3. **Push per bagian selesai**, dengan pesan commit yang jelas. Laporkan SHA lengkap 40 karakter + daftar file berubah + angka tes.
4. **Buat Pull Request ke `main`.** Hanya Muse yang merge, setelah audit diff + build/typecheck + deploy staging + E2E + tes browser + tes user. Jangan merge sendiri.

## Yang dilarang

- **Tidak ada push langsung ke `main`.** Tidak ada force-push. Tidak ada rewrite history pada branch yang sudah dipakai orang lain.
- **Tidak ada auto-deploy.** CI hanya cek; deployment dilakukan Muse secara manual per tahap.
- Jangan menyentuh staging live, DB staging, atau produksi. Jangan mengubah konfigurasi/infrastruktur di luar otorisasi.
- Jangan menulis **CHANGELOG.md, README.md, atau log** — itu wilayah Muse (kecuali tugas dokumentasi yang secara eksplisit diperintahkan Muse).
- Jangan mengubah `package.json` atau file versi tanpa instruksi eksplisit.

## Syarat Pull Request

PR baru bisa di-review bila:

- [ ] Typecheck hijau: `npm run typecheck`
- [ ] Build hijau: `npm run build:api` dan `npm run build:web`
- [ ] Suite hijau (lihat [AGENT.md](AGENT.md) untuk perintahnya) — sebutkan angka X/Y per modul, bukan klaim "lolos"
- [ ] Tes browser hijau bila menyentuh alur UI (`node tests/browser/popup-run.mjs` untuk penolakan; `node tests/browser/run.mjs` untuk platform)
- [ ] Tidak ada file kredensial, `.env`, token, cookie, atau data asli di diff
- [ ] Tidak ada dependensi baru tanpa persetujuan owner
- [ ] Migrasi baru (bila ada) bernomor urut dan tidak mengedit migrasi lama
- [ ] Deskripsi PR berisi: ruang lingkup, file berubah + alasan, hasil tes dengan angka, keputusan yang diambil, dan pertanyaan terbuka

"Codex said done" bukan bukti. Bukti adalah SHA + diff + angka run.

## Data dan keamanan

- **Semua data tes harus sintetis.** Dilarang memakai data produksi, backup, dump, password/hash asli, atau token akun nyata. Jangan kirim data asli ke agen, repo, atau chat.
- Jangan commit kredensial, cookie, token sesi, atau file environment.
- Screenshot harus berasal dari aplikasi yang benar-benar berjalan; jangan pakai mockup atau gambar generatif.

## Aturan teknis yang mengikat

- Stack terkunci: Next.js 16, React 19, NestJS 11, Drizzle, Zod, PostgreSQL 16 native, MinIO, Docker Compose. Tanpa Supabase, Workers, Prisma, Better Auth.
- Uang memakai PostgreSQL `numeric`; PPN 11%. Snapshot harga immutable; penyesuaian hanya lewat Override Total.
- Izin adalah data (registry tabel, default OFF kecuali superadmin). Jangan membuat bypass superadmin. Jangan memberi grant sensitif ke role `custom` diam-diam.
- Operator ketiga = **"Vendor Outsourcing SDM"**. "PT ERA" dilarang di kode, dokumen, label, seed, dan tes.
- Penolakan 403/428/401 tampil sebagai popup; isian form dan file upload tetap utuh.
- Semver: revisi kecil hanya menaikkan patch (patch adalah bilangan bulat tak terbatas).

Aturan kerja lengkap untuk agen: [AGENT.md](AGENT.md). Arsitektur dan invarian: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
