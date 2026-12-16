# Screenshot aplikasi FIMO Core Next

## Galeri v3.0.0 finalisasi — staging live, 16 Desember 2026

Screenshot berikut diambil dari staging live FIMO Core Next v3.0.0
finalisasi (UX Next V2 + Ringkasan Operasional + Tema Klasik/UX 2,
footer v3.0.0) pada 16 Desember 2026, viewport 1440 × 1000, gaya UX 2. Data yang tampil adalah data staging, yaitu salinan data
operasional; repo ini private. File gambar ada di `screenshots/v3/`.

### Login

![Login](screenshots/v3/01-login.jpg)

Route `/login`.

### Dashboard operasional

![Dashboard operasional](screenshots/v3/02-dashboard.jpg)

Route `/` — KPI armada/booking/pendapatan dan kalender operasional.

### Booking branding

![Booking branding](screenshots/v3/03-branding-booking.jpg)

Route `/branding/bookings`.

### Nota Dinas

![Nota Dinas](screenshots/v3/04-nota-dinas.jpg)

Route `/branding/documents`.

### Klaim subsidi

![Klaim subsidi](screenshots/v3/05-klaim.jpg)

Route `/claim`.

### SPM

![SPM](screenshots/v3/06-spm.jpg)

Route `/spm`.

### Ringkasan Operasional — Operasional Bus

![Operasional Bus](screenshots/v3/07-operasional-bus.jpg)

Route `/operasional/bus`.

### Ringkasan Operasional — Transaksi & Penumpang

![Transaksi & Penumpang](screenshots/v3/08-operasional-transaksi.jpg)

Route `/operasional/transaksi`.

---

## Arsip pin v1.0.0 (9 Desember 2026)

Bagian di bawah ini adalah dokumentasi screenshot pin v1.0.0 apa
adanya: sumber branch `build/auth`, data sintetis, 36 screenshot di
`screenshots/`. Dipertahankan sebagai arsip; untuk tampilan terkini
lihat galeri v3.0.0 di atas.

## Screenshot aplikasi berjalan

Sumber: `build/auth d3a088b0b853fe8760745999fc28fdab80c99f67`. Waktu pengambilan UTC: 2026-12-09T12:04:30.180704+00:00. Chromium memakai viewport 1440 × 1000 dan reduced motion. Aplikasi Next/Nest berjalan lokal dengan PostgreSQL disposable. Akun, bus, master dan klaim yang digunakan seluruhnya sintetis. Screenshot diambil langsung dengan Playwright; tidak memakai mockup, generator gambar atau penyuntingan isi layar.

Screenshot menangkap viewport, bukan seluruh halaman panjang. Modul tanpa fixture transaksi menampilkan empty state yang nyata. Photo Stamp adalah tampilan aplikasi tertanam; tidak ada foto produksi yang diunggah. Redirect alokasi dan surat tanpa referensi diberi keterangan eksplisit.

Manifest memuat route, path yang benar-benar dirender, status HTTP, viewport dan SHA-256 PNG: [manifest.json](screenshots/manifest.json). UUID pada path detail adalah fixture sintetis, bukan identitas produksi. Screenshot tidak memuat cookie/token atau password.

| File | Halaman diminta | Catatan |
|---|---|---|
| [01-login.png](screenshots/01-login.jpg) | `/login` | HTTP 200; data sintetis |
| [02-buses.png](screenshots/02-buses.jpg) | `/branding/buses` | HTTP 200; data sintetis |
| [03-admin-users-detail.png](screenshots/03-admin-users-detail.jpg) | `/admin/users/[id]` | HTTP 200; data sintetis |
| [04-admin-users.png](screenshots/04-admin-users.jpg) | `/admin/users` | HTTP 200; data sintetis |
| [05-agent.png](screenshots/05-agent.jpg) | `/agent` | HTTP 200; data sintetis |
| [06-branding-alokasi.png](screenshots/06-branding-alokasi.jpg) | `/branding/alokasi` | Redirect ke /branding/pendapatan |
| [07-branding-bookings.png](screenshots/07-branding-bookings.jpg) | `/branding/bookings` | HTTP 200; data sintetis |
| [08-branding-documents.png](screenshots/08-branding-documents.jpg) | `/branding/documents` | HTTP 200; data sintetis |
| [09-branding-history.png](screenshots/09-branding-history.jpg) | `/branding/history` | HTTP 200; data sintetis |
| [10-branding-kanban.png](screenshots/10-branding-kanban.jpg) | `/branding/kanban` | HTTP 200; data sintetis |
| [11-branding.png](screenshots/11-branding.jpg) | `/branding` | HTTP 200; data sintetis |
| [12-branding-pendapatan-klaim.png](screenshots/12-branding-pendapatan-klaim.jpg) | `/branding/pendapatan/klaim` | HTTP 200; data sintetis |
| [13-branding-pendapatan.png](screenshots/13-branding-pendapatan.jpg) | `/branding/pendapatan` | HTTP 200; data sintetis |
| [14-branding-pricing.png](screenshots/14-branding-pricing.jpg) | `/branding/pricing` | HTTP 200; data sintetis |
| [15-branding-rekap-bus.png](screenshots/15-branding-rekap-bus.jpg) | `/branding/rekap-bus` | HTTP 200; data sintetis |
| [16-branding-surat-berakhir.png](screenshots/16-branding-surat-berakhir.jpg) | `/branding/surat-berakhir` | Keadaan tanpa referensi transaksi |
| [17-change-password.png](screenshots/17-change-password.jpg) | `/change-password` | HTTP 200; data sintetis |
| [18-claim-detail.png](screenshots/18-claim-detail.jpg) | `/claim/[id]` | HTTP 200; data sintetis |
| [19-claim-kanban.png](screenshots/19-claim-kanban.jpg) | `/claim/kanban` | HTTP 200; data sintetis |
| [20-claim-list.png](screenshots/20-claim-list.jpg) | `/claim/list` | HTTP 200; data sintetis |
| [21-claim-master.png](screenshots/21-claim-master.jpg) | `/claim/master` | HTTP 200; data sintetis |
| [22-claim-new.png](screenshots/22-claim-new.jpg) | `/claim/new` | HTTP 200; data sintetis |
| [23-claim.png](screenshots/23-claim.jpg) | `/claim` | HTTP 200; data sintetis |
| [24-claim-reports.png](screenshots/24-claim-reports.jpg) | `/claim/reports` | HTTP 200; data sintetis |
| [25-claim-verify.png](screenshots/25-claim-verify.jpg) | `/claim/verify` | HTTP 200; data sintetis |
| [26-home.png](screenshots/26-home.jpg) | `/home` | HTTP 200; data sintetis |
| [27-notifications.png](screenshots/27-notifications.jpg) | `/notifications` | HTTP 200; data sintetis |
| [28-dashboard.png](screenshots/28-dashboard.jpg) | `/` | HTTP 200; data sintetis |
| [29-photo-stamp.png](screenshots/29-photo-stamp.jpg) | `/photo-stamp` | HTTP 200; data sintetis |
| [30-search.png](screenshots/30-search.jpg) | `/search` | HTTP 200; data sintetis |
| [31-spm.png](screenshots/31-spm.jpg) | `/spm` | HTTP 200; data sintetis |
| [32-spm-penalties.png](screenshots/32-spm-penalties.jpg) | `/spm/penalties` | HTTP 200; data sintetis |
| [33-spm-rates.png](screenshots/33-spm-rates.jpg) | `/spm/rates` | HTTP 200; data sintetis |
| [34-spm-reconciliation.png](screenshots/34-spm-reconciliation.jpg) | `/spm/reconciliation` | HTTP 200; data sintetis |
| [35-workspace-applications.png](screenshots/35-workspace-applications.jpg) | `/workspace/applications` | HTTP 200; data sintetis |
| [36-workspace-drive.png](screenshots/36-workspace-drive.jpg) | `/workspace/drive` | HTTP 200; data sintetis |

### /login

![/login — aplikasi berjalan dengan fixture sintetis](screenshots/01-login.jpg)

### /branding/buses

![/branding/buses — aplikasi berjalan dengan fixture sintetis](screenshots/02-buses.jpg)

### /admin/users/[id]

![/admin/users/[id] — aplikasi berjalan dengan fixture sintetis](screenshots/03-admin-users-detail.jpg)

### /admin/users

![/admin/users — aplikasi berjalan dengan fixture sintetis](screenshots/04-admin-users.jpg)

### /agent

![/agent — aplikasi berjalan dengan fixture sintetis](screenshots/05-agent.jpg)

### /branding/alokasi

![/branding/alokasi — aplikasi berjalan dengan fixture sintetis](screenshots/06-branding-alokasi.jpg)

### /branding/bookings

![/branding/bookings — aplikasi berjalan dengan fixture sintetis](screenshots/07-branding-bookings.jpg)

### /branding/documents

![/branding/documents — aplikasi berjalan dengan fixture sintetis](screenshots/08-branding-documents.jpg)

### /branding/history

![/branding/history — aplikasi berjalan dengan fixture sintetis](screenshots/09-branding-history.jpg)

### /branding/kanban

![/branding/kanban — aplikasi berjalan dengan fixture sintetis](screenshots/10-branding-kanban.jpg)

### /branding

![/branding — aplikasi berjalan dengan fixture sintetis](screenshots/11-branding.jpg)

### /branding/pendapatan/klaim

![/branding/pendapatan/klaim — aplikasi berjalan dengan fixture sintetis](screenshots/12-branding-pendapatan-klaim.jpg)

### /branding/pendapatan

![/branding/pendapatan — aplikasi berjalan dengan fixture sintetis](screenshots/13-branding-pendapatan.jpg)

### /branding/pricing

![/branding/pricing — aplikasi berjalan dengan fixture sintetis](screenshots/14-branding-pricing.jpg)

### /branding/rekap-bus

![/branding/rekap-bus — aplikasi berjalan dengan fixture sintetis](screenshots/15-branding-rekap-bus.jpg)

### /branding/surat-berakhir

![/branding/surat-berakhir — aplikasi berjalan dengan fixture sintetis](screenshots/16-branding-surat-berakhir.jpg)

### /change-password

![/change-password — aplikasi berjalan dengan fixture sintetis](screenshots/17-change-password.jpg)

### /claim/[id]

![/claim/[id] — aplikasi berjalan dengan fixture sintetis](screenshots/18-claim-detail.jpg)

### /claim/kanban

![/claim/kanban — aplikasi berjalan dengan fixture sintetis](screenshots/19-claim-kanban.jpg)

### /claim/list

![/claim/list — aplikasi berjalan dengan fixture sintetis](screenshots/20-claim-list.jpg)

### /claim/master

![/claim/master — aplikasi berjalan dengan fixture sintetis](screenshots/21-claim-master.jpg)

### /claim/new

![/claim/new — aplikasi berjalan dengan fixture sintetis](screenshots/22-claim-new.jpg)

### /claim

![/claim — aplikasi berjalan dengan fixture sintetis](screenshots/23-claim.jpg)

### /claim/reports

![/claim/reports — aplikasi berjalan dengan fixture sintetis](screenshots/24-claim-reports.jpg)

### /claim/verify

![/claim/verify — aplikasi berjalan dengan fixture sintetis](screenshots/25-claim-verify.jpg)

### /home

![/home — aplikasi berjalan dengan fixture sintetis](screenshots/26-home.jpg)

### /notifications

![/notifications — aplikasi berjalan dengan fixture sintetis](screenshots/27-notifications.jpg)

### /

![/ — aplikasi berjalan dengan fixture sintetis](screenshots/28-dashboard.jpg)

### /photo-stamp

![/photo-stamp — aplikasi berjalan dengan fixture sintetis](screenshots/29-photo-stamp.jpg)

### /search

![/search — aplikasi berjalan dengan fixture sintetis](screenshots/30-search.jpg)

### /spm

![/spm — aplikasi berjalan dengan fixture sintetis](screenshots/31-spm.jpg)

### /spm/penalties

![/spm/penalties — aplikasi berjalan dengan fixture sintetis](screenshots/32-spm-penalties.jpg)

### /spm/rates

![/spm/rates — aplikasi berjalan dengan fixture sintetis](screenshots/33-spm-rates.jpg)

### /spm/reconciliation

![/spm/reconciliation — aplikasi berjalan dengan fixture sintetis](screenshots/34-spm-reconciliation.jpg)

### /workspace/applications

![/workspace/applications — aplikasi berjalan dengan fixture sintetis](screenshots/35-workspace-applications.jpg)

### /workspace/drive

![/workspace/drive — aplikasi berjalan dengan fixture sintetis](screenshots/36-workspace-drive.jpg)

