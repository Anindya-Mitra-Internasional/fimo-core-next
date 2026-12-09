# FIMO Core Next v1.0.0

FIMO Core Next adalah rebuild aplikasi Fleet Integrated Management & Operations untuk pengelolaan armada, branding bus, temuan SPM, Nota Dinas, dan klaim subsidi. Implementasi mengacu pada FIMO stable v2.9.13, pin `a07373c52568aa878d426fcf0f459cf0860e7a18`, dengan backend yang ditulis ulang.

> **Status integrasi, 9 Desember 2026:** repository tetap **PRIVATE**. Branch `docs/v1-release` dibuat dari main `977549f8e6310a2a5237555319e216079a467644` dan hanya berisi dokumentasi beserta screenshot. Kode aplikasi berada pada branch modul di bawah, **belum di main**. v1.0.0 adalah target integrasi; dokumentasi ini tidak menerbitkan Git tag maupun GitHub Release. Muse menggabungkan modul secara berurutan, kemudian dokumentasi terakhir.

## Kode yang menjadi rujukan

| Branch | Commit terverifikasi |
|---|---|
| `build/bus` | `2341114c59066bbe7d2ad4b4293fe32bc35e7fcb` |
| `build/pricing` | `12004181f7dcbc32475a5710af6245d09f145636` |
| `build/booking` | `2e46976f62500b1cb74ad09b0f8f1955be6540be` |
| `build/spm` | `f1c7963902238df58ccfaf41ffd123e4da25f939` |
| `build/nota` | `bd869fef7f1339abb67e591e66fbdedfbb251a43` |
| `build/klaim` | `0080bfbca2f6553c125b156b384fafaa045ddc21` |
| `build/auth` | `d3a088b0b853fe8760745999fc28fdab80c99f67` |

Semua branch modul membentuk satu rantai. [Tree kumulatif Auth](https://github.com/garulangit/fimo-core-next/tree/d3a088b0b853fe8760745999fc28fdab80c99f67) sudah memuat tujuh modul. Jangan menjalankan perintah build pada branch dokumentasi yang tidak mempunyai `package.json`.

| Modul | Status nyata dalam tree rujukan | Halaman utama |
|---|---|---|
| Bus | Master armada, CRUD, pencarian dan pembatasan penghapusan tersedia | `/branding/buses` |
| Pricing | Versi tarif, publikasi immutable dan perhitungan quote tersedia | `/branding/pricing` |
| Booking | Transaksi, kanban, riwayat, dokumen dan rekap tersedia | `/branding/bookings` |
| SPM | Tarif, temuan, rekonsiliasi, pemetaan dan denda tersedia | `/spm` |
| Nota Dinas | Penomoran, tanda tangan, FINAL dan PDF tersedia | `/branding/documents` |
| Klaim | Master, pengajuan, verifikasi, laporan dan arsip tersedia | `/claim` |
| Auth dan platform | Login, administrasi izin, dashboard, pencarian, notifikasi, Photo Stamp/overtime, Workspace dan Agent scope tersedia | `/login`, `/admin/users`, `/home` |

Inventaris mencatat **36 file halaman, termasuk satu redirect**; bukan 36 tampilan unik. Lihat [halaman dan route API](docs/INVENTORY.md). Keberadaan fitur dalam tree tidak berarti sudah di-merge, diaudit seluruhnya, atau identik secara piksel dengan stable.

## Stack dan arsitektur

Next.js 16 + React 19 untuk web, NestJS 11 untuk API, Drizzle dan Zod untuk akses/validasi data, PostgreSQL 16 native untuk transaksi, serta MinIO untuk objek privat. Docker Compose mendefinisikan empat layanan: `web`, `api`, `postgres`, `minio`. Detail versi terikat pada [package-lock.json](https://github.com/garulangit/fimo-core-next/tree/d3a088b0b853fe8760745999fc28fdab80c99f67/package-lock.json).

Browser → Next.js → NestJS → PostgreSQL / MinIO. Identitas bus hidup berasal dari satu master; dokumen historis memakai snapshot. Uang dihitung dengan PostgreSQL `numeric`; API mengirim nominal desimal sebagai string. [Arsitektur lengkap](docs/ARCHITECTURE.md).

## Menjalankan

Checkout sumber aplikasi yang dipin, bukan branch dokumen:

```bash
git clone --branch build/auth https://github.com/garulangit/fimo-core-next.git
cd fimo-core-next
git checkout --detach d3a088b0b853fe8760745999fc28fdab80c99f67
npm ci
npm run typecheck
npm run build:api
npm run build:web
```

Untuk proses lokal, siapkan PostgreSQL, MinIO dan variabel lingkungan menurut [SETUP](docs/SETUP.md); jalankan `npm run start:api` dan `npm run start:web` pada terminal terpisah. Untuk Docker, siapkan berkas environment privat yang dijelaskan di SETUP lalu jalankan `docker compose --env-file /path/privat/fimo.env up -d --build`.

URL Compose bawaan adalah `http://localhost:3000/login` **pada mesin tempat Compose berjalan**. Akun pertama dibuat operator melalui `scripts/bootstrap-admin.mjs`; signup publik tidak tersedia.

## Screenshot aplikasi asli

Diambil dari Next/Nest yang benar-benar berjalan pada SHA di atas, menggunakan PostgreSQL disposable dan data sintetis. Kondisi kosong pada sejumlah modul memang kondisi fixture, bukan mockup. [Galeri semua halaman dan manifest](docs/SCREENSHOTS.md).

![Login FIMO](docs/screenshots/01-login.png)
![Master Bus FIMO dengan data sintetis](docs/screenshots/02-buses.png)

<details>
<summary>Screenshot halaman lainnya (34 tangkapan)</summary>

**/admin/users/[id]**

![/admin/users/[id]](docs/screenshots/03-admin-users-detail.png)

**/admin/users**

![/admin/users](docs/screenshots/04-admin-users.png)

**/agent**

![/agent](docs/screenshots/05-agent.png)

**/branding/alokasi** — redirect ke rekap pendapatan

![/branding/alokasi](docs/screenshots/06-branding-alokasi.png)

**/branding/bookings**

![/branding/bookings](docs/screenshots/07-branding-bookings.png)

**/branding/documents**

![/branding/documents](docs/screenshots/08-branding-documents.png)

**/branding/history**

![/branding/history](docs/screenshots/09-branding-history.png)

**/branding/kanban**

![/branding/kanban](docs/screenshots/10-branding-kanban.png)

**/branding**

![/branding](docs/screenshots/11-branding.png)

**/branding/pendapatan/klaim**

![/branding/pendapatan/klaim](docs/screenshots/12-branding-pendapatan-klaim.png)

**/branding/pendapatan**

![/branding/pendapatan](docs/screenshots/13-branding-pendapatan.png)

**/branding/pricing**

![/branding/pricing](docs/screenshots/14-branding-pricing.png)

**/branding/rekap-bus**

![/branding/rekap-bus](docs/screenshots/15-branding-rekap-bus.png)

**/branding/surat-berakhir**

![/branding/surat-berakhir](docs/screenshots/16-branding-surat-berakhir.png)

**/change-password**

![/change-password](docs/screenshots/17-change-password.png)

**/claim/[id]**

![/claim/[id]](docs/screenshots/18-claim-detail.png)

**/claim/kanban**

![/claim/kanban](docs/screenshots/19-claim-kanban.png)

**/claim/list**

![/claim/list](docs/screenshots/20-claim-list.png)

**/claim/master**

![/claim/master](docs/screenshots/21-claim-master.png)

**/claim/new**

![/claim/new](docs/screenshots/22-claim-new.png)

**/claim**

![/claim](docs/screenshots/23-claim.png)

**/claim/reports**

![/claim/reports](docs/screenshots/24-claim-reports.png)

**/claim/verify**

![/claim/verify](docs/screenshots/25-claim-verify.png)

**/home**

![/home](docs/screenshots/26-home.png)

**/notifications**

![/notifications](docs/screenshots/27-notifications.png)

**/**

![/](docs/screenshots/28-dashboard.png)

**/photo-stamp**

![/photo-stamp](docs/screenshots/29-photo-stamp.png)

**/search**

![/search](docs/screenshots/30-search.png)

**/spm**

![/spm](docs/screenshots/31-spm.png)

**/spm/penalties**

![/spm/penalties](docs/screenshots/32-spm-penalties.png)

**/spm/rates**

![/spm/rates](docs/screenshots/33-spm-rates.png)

**/spm/reconciliation**

![/spm/reconciliation](docs/screenshots/34-spm-reconciliation.png)

**/workspace/applications**

![/workspace/applications](docs/screenshots/35-workspace-applications.png)

**/workspace/drive**

![/workspace/drive](docs/screenshots/36-workspace-drive.png)

</details>


## Struktur kode rujukan

```text
web/                 Next App Router, komponen, aset dan route proxy
api/src/             Controller Nest, otorisasi, Drizzle dan layanan objek/PDF
db/migrations/       12 migrasi SQL, dijalankan saat API mulai
scripts/             Bootstrap admin operator
tests/               SQL/API dan browser dengan fixture sintetis
infra/minio/         Image MinIO
compose.yaml         Empat layanan dan volume persisten
```

Struktur tersebut berada di tree modul, bukan di branch dokumentasi sebelum merge.

## Batas yang belum dipenuhi

- Main belum memuat kode aplikasi; merge dan penerimaan akhir dilakukan Muse.
- Bridge percakapan eksternal Agent **belum ada**. Agent yang tersedia membaca sembilan scope data sesuai izin.
- HTTPS publik dan konfigurasi Tailscale **tidak tersedia dalam tree**. Rencana akses privat dijelaskan di [DEPLOYMENT](docs/DEPLOYMENT.md).
- Perbandingan UI yang tercatat bukan audit seluruh halaman secara piksel. Screenshot tidak membuktikan semua alur bisnis.
- Audit eksternal menyeluruh, uji beban, disaster recovery produksi dan deployment produksi belum dinyatakan selesai.

## Dokumentasi

- [Aturan agen](AGENT.md)
- [Changelog dan SHA modul](CHANGELOG.md)
- [Inventaris tree](docs/INVENTORY.md) dan [daftar file per commit](docs/MODULE-FILES.json)
- [Arsitektur](docs/ARCHITECTURE.md)
- [Setup lokal dan Compose](docs/SETUP.md)
- [Deployment dan rencana produksi](docs/DEPLOYMENT.md)
- [Pengujian dan bukti](docs/TESTING.md)
- [Galeri screenshot](docs/SCREENSHOTS.md)
- [Urutan integrasi untuk Muse](docs/RELEASE.md)
