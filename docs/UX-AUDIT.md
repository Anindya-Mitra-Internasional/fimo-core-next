# Audit UX FIMO v1–v5

Basis main v3.0.0 `9c2468805f65a505937c79ae5b8efc8545611c84`. Audit kode dan render lokal memakai data sintetis. Fokus pada tugas pemasaran, kerja sama dan pemeriksa. Prioritas tinggi berarti potensi salah data atau pekerjaan ulang. Prioritas sedang berarti navigasi atau pembacaan terhambat.

| Alur dan bukti awal | Dampak | Kriteria penerimaan |
|---|---|---|
| Dashboard di 390 px, `globals.css` dan `OperationsCalendar.tsx` | Sedang. Grafik mini menyempitkan teks KPI, detail hari terpilih berada di bawah daftar | KPI terbaca, kalender bisa dicapai langsung, pemilihan hari punya indikator dan fokus detail |
| `BottomNav.tsx` memilih LAPORAN_SUBS[0] | Sedang. Dua laporan tak dapat dipilih langsung di menu bawah | Ketiga laporan tampil sesuai izin dan menu dapat ditutup dengan Escape |
| `NavLinks.tsx`, `home/page.tsx` | Sedang. Dua item aktif di sublaporan, izin dokumen saja tidak punya pintasan di Beranda | Tujuan aktif jelas dan ada akses Dokumen untuk staf terbatas |
| `branding/layout.tsx` dan `bookings/page.tsx` | Sedang. Dua tombol tambah, tautan header dapat melepas filter | Satu pemicu di daftar yang membuka dialog tanpa mengganti URL |
| `BookingDialog.tsx`, `PaymentPlan.tsx` | Tinggi. Mengubah periode menghapus pilihan, sulit menemukan bus tanpa penempatan, selisih alokasi membingungkan | Peringatan sebelum mengubah periode berisi pilihan, pintasan ke bus belum lengkap, penjelasan sisa atau kelebihan |
| `MonthRecapTable.tsx` dan `FleetMatrix.tsx` | Tinggi. Nilai laporan mobile tanpa label, identitas bus hilang saat menggulir | Nominal, periode dan status teridentifikasi saat membuka detail, identitas bus terlihat di matriks |
| `claim/new/page.tsx` | Tinggi. Bulan 01–09 dari Intl tidak cocok dengan option 1–9. Master kosong tetap menawarkan kirim | Nilai bulan tepat, prasyarat terlihat sebelum mengisi |
| `SpmPrototype.tsx` | Tinggi. Tahun yang belum selesai diketik memicu permintaan, angka kosong bisa terbaca sebagai nol | Tahun divalidasi, status pemuatan dan kegagalan jelas, reset filter tersedia |
| `branding/documents/page.tsx` | Sedang. Empat tenggat muncul sekaligus untuk dua skema berbeda | Hanya tenggat relevan ikut dikirim, isian dapat dipulihkan saat beralih |
| `photo-stamp/page.tsx` dan iframe | Sedang. Pengguna menggulir jauh sebelum unggah, ticker bergerak | Pilihan mode dan unggah mudah dijangkau, catatan tetap terbaca |
| Agent, pengaturan, Workspace | Sedang. Deskripsi chat berbeda dari fungsi baca, label input dan fokus perlu diperiksa | Sumber data jelas, kontrol punya nama, navigasi keyboard dapat diuji |

## Prototipe alur

- Dari Dashboard, buka Kalender → pilih hari atau kelompok acara → baca agenda → buka referensi.
- Dari menu bawah Branding, pilih salah satu laporan langsung. Pada daftar booking, buka dialog → isi periode → pilih beberapa bus → lengkapi penempatan yang tertinggal → periksa alokasi PKS → simpan.
- Di Dokumen, isi identitas dan referensi → pilih skema → isi tenggat yang relevan → buat draft. Di Klaim, periksa ketersediaan master sebelum input. Di SPM, perbaiki tahun atau ulangi pemuatan tanpa mengulang semua filter.

Validasi tampilan menggunakan build lokal dan tangkapan layar asli. Pengujian kegunaan bersama staf dan sertifikasi aksesibilitas formal memerlukan evaluasi terpisah.
