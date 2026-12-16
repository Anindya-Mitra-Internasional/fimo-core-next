# Inventaris tree terverifikasi

Sumber: `build/auth d3a088b0b853fe8760745999fc28fdab80c99f67`, kumulatif tujuh branch modul. Main yang diperiksa masih `977549f8e6310a2a5237555319e216079a467644` dan hanya memiliki README. Tidak ada modul yang diklaim sudah berada di main.

## Modul dan pekerjaan belum tersimpan

Ketujuh modul Bus, Pricing, Booking, SPM, Nota, Klaim, Auth beserta platform ditemukan di tree remote. Tidak ada modul dari tujuh modul tersebut yang BELUM ADA dalam tree kumulatif. Status “ada” tidak menggantikan audit atau penerimaan fitur.

Semua worktree build/* bersih saat inventaris. Empat draf lokal lama parity/phase-b tetap dikecualikan sesuai instruksi owner: packages/db/src/migrate.ts, packages/db/src/schema.ts, packages/validation/src/buses.ts, packages/db/drizzle/0008_bus_parity.sql. File tersebut bukan sumber dokumentasi aplikasi ini.

Daftar perubahan per commit tersedia di [MODULE-FILES.json](MODULE-FILES.json). Branch dan SHA lengkap tersedia di [README](../README.md).

## Halaman Next App Router

Terdapat 36 file page.tsx: 35 route render dan satu redirect. Path dinamis memakai UUID sintetis saat screenshot. Not-found/forbidden/unauthorized serta layout tidak dihitung sebagai halaman modul.

| URL | File sumber | Keterangan |
|---|---|---|
| `/admin/users/[id]` | [web/app/admin/users/[id]/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/admin/users/%5Bid%5D/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/admin/users` | [web/app/admin/users/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/admin/users/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/agent` | [web/app/agent/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/agent/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/branding/alokasi` | [web/app/branding/alokasi/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/branding/alokasi/page.tsx) | Redirect ke /branding/pendapatan |
| `/branding/bookings` | [web/app/branding/bookings/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/branding/bookings/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/branding/buses` | [web/app/branding/buses/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/branding/buses/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/branding/documents` | [web/app/branding/documents/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/branding/documents/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/branding/history` | [web/app/branding/history/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/branding/history/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/branding/kanban` | [web/app/branding/kanban/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/branding/kanban/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/branding` | [web/app/branding/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/branding/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/branding/pendapatan/klaim` | [web/app/branding/pendapatan/klaim/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/branding/pendapatan/klaim/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/branding/pendapatan` | [web/app/branding/pendapatan/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/branding/pendapatan/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/branding/pricing` | [web/app/branding/pricing/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/branding/pricing/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/branding/rekap-bus` | [web/app/branding/rekap-bus/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/branding/rekap-bus/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/branding/surat-berakhir` | [web/app/branding/surat-berakhir/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/branding/surat-berakhir/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/change-password` | [web/app/change-password/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/change-password/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/claim/[id]` | [web/app/claim/[id]/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/claim/%5Bid%5D/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/claim/kanban` | [web/app/claim/kanban/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/claim/kanban/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/claim/list` | [web/app/claim/list/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/claim/list/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/claim/master` | [web/app/claim/master/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/claim/master/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/claim/new` | [web/app/claim/new/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/claim/new/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/claim` | [web/app/claim/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/claim/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/claim/reports` | [web/app/claim/reports/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/claim/reports/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/claim/verify` | [web/app/claim/verify/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/claim/verify/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/home` | [web/app/home/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/home/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/login` | [web/app/login/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/login/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/notifications` | [web/app/notifications/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/notifications/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/` | [web/app/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/photo-stamp` | [web/app/photo-stamp/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/photo-stamp/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/search` | [web/app/search/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/search/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/spm` | [web/app/spm/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/spm/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/spm/penalties` | [web/app/spm/penalties/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/spm/penalties/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/spm/rates` | [web/app/spm/rates/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/spm/rates/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/spm/reconciliation` | [web/app/spm/reconciliation/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/spm/reconciliation/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/workspace/applications` | [web/app/workspace/applications/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/workspace/applications/page.tsx) | Render halaman; hasil uji lihat TESTING |
| `/workspace/drive` | [web/app/workspace/drive/page.tsx](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/workspace/drive/page.tsx) | Render halaman; hasil uji lihat TESTING |

Photo Stamp overtime merupakan aplikasi tertanam yang disajikan lewat route `/photo-stamp-overtime/[[...asset]]`, bukan page.tsx tambahan. Snapshot screenshot /branding/surat-berakhir tanpa referensi transaksi memperlihatkan keadaan “transaksi tidak ditemukan”; bukan bukti PDF surat berisi transaksi.

## Route API Nest

Ditemukan 89 deklarasi method/route di controller yang terdaftar pada api/src/main.ts. Prefix global adalah /api. Enumerasi statis ini membuktikan deklarasi, bukan bahwa setiap endpoint berhasil diuji untuk semua kondisi.

| Method | Route | Controller |
|---|---|---|
| GET | `/api/admin/users` | [api/src/admin.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/admin.ts) |
| GET | `/api/admin/users/:id` | [api/src/admin.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/admin.ts) |
| GET | `/api/admin/users/:id/signature` | [api/src/admin.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/admin.ts) |
| POST | `/api/admin/users` | [api/src/admin.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/admin.ts) |
| POST | `/api/admin/users/:id` | [api/src/admin.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/admin.ts) |
| GET | `/api/agent` | [api/src/agent.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/agent.ts) |
| POST | `/api/auth/login` | [api/src/auth.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/auth.ts) |
| POST | `/api/auth/password` | [api/src/auth.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/auth.ts) |
| POST | `/api/auth/logout` | [api/src/auth.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/auth.ts) |
| GET | `/api/bookings/available` | [api/src/booking.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/booking.ts) |
| POST | `/api/bookings` | [api/src/booking.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/booking.ts) |
| PATCH | `/api/bookings/:id/status` | [api/src/booking.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/booking.ts) |
| DELETE | `/api/bookings/:id` | [api/src/booking.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/booking.ts) |
| POST | `/api/bookings/:id/buses` | [api/src/booking.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/booking.ts) |
| GET | `/api/bookings/choices` | [api/src/booking.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/booking.ts) |
| PATCH | `/api/bookings/:id` | [api/src/booking.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/booking.ts) |
| POST | `/api/bookings/:id/group-status` | [api/src/booking.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/booking.ts) |
| GET | `/api/bookings/:id/surat` | [api/src/booking.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/booking.ts) |
| GET | `/api/bookings/:id/adjustments/preview` | [api/src/booking.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/booking.ts) |
| GET | `/api/bookings/:id/adjustments` | [api/src/booking.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/booking.ts) |
| POST | `/api/bookings/:id/adjustments` | [api/src/booking.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/booking.ts) |
| GET | `/api/bookings` | [api/src/booking.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/booking.ts) |
| DELETE | `/api/buses/session` | [api/src/buses.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/buses.ts) |
| GET | `/api/buses/context` | [api/src/buses.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/buses.ts) |
| GET | `/api/buses` | [api/src/buses.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/buses.ts) |
| GET | `/api/buses/:id` | [api/src/buses.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/buses.ts) |
| POST | `/api/buses` | [api/src/buses.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/buses.ts) |
| PATCH | `/api/buses/:id` | [api/src/buses.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/buses.ts) |
| DELETE | `/api/buses/:id` | [api/src/buses.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/buses.ts) |
| POST | `/api/claim/claims/:id/documents` | [api/src/claim-files.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/claim-files.ts) |
| GET | `/api/claim/claims/:id/documents/:eid` | [api/src/claim-files.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/claim-files.ts) |
| GET | `/api/claim/claims/:id/pdf` | [api/src/claim-files.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/claim-files.ts) |
| GET | `/api/claim/claims/:id/summary` | [api/src/claim-files.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/claim-files.ts) |
| GET | `/api/claim/master` | [api/src/claim-master.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/claim-master.ts) |
| POST | `/api/claim/master` | [api/src/claim-master.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/claim-master.ts) |
| GET | `/api/claim/claims` | [api/src/claims.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/claims.ts) |
| GET | `/api/claim/claims/:id` | [api/src/claims.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/claims.ts) |
| POST | `/api/claim/claims` | [api/src/claims.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/claims.ts) |
| POST | `/api/claim/claims/:id` | [api/src/claims.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/claims.ts) |
| GET | `/api/branding/expiration/preview` | [api/src/expiration.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/expiration.ts) |
| GET | `/api/branding/expiration/:ref/pdf` | [api/src/expiration.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/expiration.ts) |
| POST | `/api/branding/expiration/:ref/pdf` | [api/src/expiration.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/expiration.ts) |
| POST | `/api/branding/clients` | [api/src/files.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/files.ts) |
| POST | `/api/branding/documents` | [api/src/files.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/files.ts) |
| POST | `/api/branding/photos` | [api/src/files.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/files.ts) |
| DELETE | `/api/branding/documents/:id` | [api/src/files.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/files.ts) |
| GET | `/api/branding/documents/:id/content` | [api/src/files.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/files.ts) |
| GET | `/api/branding/documents` | [api/src/files.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/files.ts) |
| GET | `/api/branding/income` | [api/src/income.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/income.ts) |
| POST | `/api/branding/income/total` | [api/src/income.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/income.ts) |
| POST | `/api/branding/income/reports` | [api/src/income.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/income.ts) |
| GET | `/api/branding/income/reports/:id` | [api/src/income.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/income.ts) |
| GET | `/api/branding/nota` | [api/src/nota.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/nota.ts) |
| GET | `/api/branding/nota/signature` | [api/src/nota.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/nota.ts) |
| POST | `/api/branding/nota/signature` | [api/src/nota.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/nota.ts) |
| POST | `/api/branding/nota` | [api/src/nota.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/nota.ts) |
| GET | `/api/branding/nota/:id/pdf` | [api/src/nota.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/nota.ts) |
| GET | `/api/branding/nota/:id` | [api/src/nota.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/nota.ts) |
| PATCH | `/api/branding/nota/:id` | [api/src/nota.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/nota.ts) |
| POST | `/api/branding/nota/:id/sign` | [api/src/nota.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/nota.ts) |
| POST | `/api/branding/nota/:id/final` | [api/src/nota.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/nota.ts) |
| DELETE | `/api/branding/nota/:id` | [api/src/nota.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/nota.ts) |
| GET | `/api/notifications` | [api/src/notifications.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/notifications.ts) |
| POST | `/api/notifications/read-all` | [api/src/notifications.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/notifications.ts) |
| PATCH | `/api/notifications/:id/state` | [api/src/notifications.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/notifications.ts) |
| GET | `/api/branding/overview` | [api/src/overview.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/overview.ts) |
| GET | `/api/dashboard` | [api/src/platform-dashboard.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/platform-dashboard.ts) |
| GET | `/api/search` | [api/src/platform-search.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/platform-search.ts) |
| GET | `/api/pricing/versions` | [api/src/pricing.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/pricing.ts) |
| GET | `/api/pricing/versions/:version` | [api/src/pricing.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/pricing.ts) |
| POST | `/api/pricing/versions` | [api/src/pricing.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/pricing.ts) |
| POST | `/api/pricing/quote` | [api/src/pricing.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/pricing.ts) |
| GET | `/api/branding/recap/months` | [api/src/recap.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/recap.ts) |
| GET | `/api/branding/recap/buses` | [api/src/recap.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/recap.ts) |
| GET | `/api/branding/recap/:kind/export` | [api/src/recap.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/recap.ts) |
| GET | `/api/session` | [api/src/session.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/session.ts) |
| GET | `/api/spm/overview` | [api/src/spm-report.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/spm-report.ts) |
| GET | `/api/spm/reconciliation/report` | [api/src/spm-report.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/spm-report.ts) |
| GET | `/api/spm/rates` | [api/src/spm.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/spm.ts) |
| POST | `/api/spm/rates` | [api/src/spm.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/spm.ts) |
| GET | `/api/spm/batches` | [api/src/spm.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/spm.ts) |
| POST | `/api/spm/findings` | [api/src/spm.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/spm.ts) |
| GET | `/api/spm/findings` | [api/src/spm.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/spm.ts) |
| GET | `/api/spm/mapping-buses` | [api/src/spm.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/spm.ts) |
| PATCH | `/api/spm/findings/:id` | [api/src/spm.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/spm.ts) |
| GET | `/api/spm/reconciliation/summary` | [api/src/spm.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/spm.ts) |
| POST | `/api/spm/penalties` | [api/src/spm.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/spm.ts) |
| GET | `/api/spm/penalties` | [api/src/spm.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/spm.ts) |
| PATCH | `/api/spm/penalties/:id` | [api/src/spm.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/api/src/spm.ts) |

Controller tertentu memakai satu POST dengan discriminator aksi (misalnya _action pada Klaim atau action pada admin), sehingga jumlah operasi bisnis lebih banyak daripada jumlah deklarasi route. Redirect, rewrite dan server action Next tidak dihitung sebagai controller Nest tambahan.

## Route server Next

- [web/app/api/search/route.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/api/search/route.ts): GET /api/search, menggabungkan hasil API dengan katalog Workspace sesuai izin.
- [web/app/photo-stamp-overtime/[[...asset]]/route.ts](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/app/photo-stamp-overtime/%5B%5B...asset%5D%5D/route.ts): penyajian aset aplikasi tertanam setelah pemeriksaan izin.
- Rewrite di [web/next.config.mjs](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/web/next.config.mjs) dan server actions pada folder branding meneruskan operasi ke Nest. Halaman Pricing menggunakan helper server; jangan menganggap setiap URL API Nest otomatis mempunyai rewrite browser.

## Migrasi

- [db/migrations/0001_bus.sql](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/db/migrations/0001_bus.sql)
- [db/migrations/0002_booking_operator.sql](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/db/migrations/0002_booking_operator.sql)
- [db/migrations/0003_pricing.sql](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/db/migrations/0003_pricing.sql)
- [db/migrations/0004_booking.sql](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/db/migrations/0004_booking.sql)
- [db/migrations/0005_booking_files.sql](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/db/migrations/0005_booking_files.sql)
- [db/migrations/0006_booking_income.sql](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/db/migrations/0006_booking_income.sql)
- [db/migrations/0007_notifications.sql](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/db/migrations/0007_notifications.sql)
- [db/migrations/0008_spm.sql](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/db/migrations/0008_spm.sql)
- [db/migrations/0009_nota.sql](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/db/migrations/0009_nota.sql)
- [db/migrations/0010_claim.sql](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/db/migrations/0010_claim.sql)
- [db/migrations/0011_platform.sql](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/db/migrations/0011_platform.sql)
- [db/migrations/0012_auth.sql](https://github.com/garulangit/fimo-core-next/blob/d3a088b0b853fe8760745999fc28fdab80c99f67/db/migrations/0012_auth.sql)

## BELUM ADA / belum terbukti

| Komponen | Bukti batas |
|---|---|
| Kode aplikasi di main sebelum merge | Main hanya README |
| Bridge percakapan bebas Agent | UI/API hanya scope query; tidak ada bridge tersambung |
| Integrasi Tailscale | Tidak ada service/config/script pada tree |
| HTTPS publik/domain/TLS | Tidak ada konfigurasi ingress publik pada tree |
| Halaman editor role terpisah | Tidak ada /admin/roles; izin diatur melalui detail akun |
| .env.example dan npm run dev | Tidak ada pada pin; SETUP memberikan langkah manual |
| Pemulihan produksi, HA dan uji beban | Tidak ditemukan bukti eksekusi yang cukup untuk klaim lulus |

Footer screenshot masih menampilkan identitas versi UI stable v2.9.13. Label dokumentasi v1.0.0 tidak diam-diam mengubah aset/kode tampilan karena scope branch ini hanya dokumentasi.

