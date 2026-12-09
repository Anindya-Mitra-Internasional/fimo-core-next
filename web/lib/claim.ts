// Logika Klaim — port setia calculation-engine.ts + validation-engine.ts legacy.
// Jumlah baris form Pendapatan Operasional di halaman detail klaim.
// UI (page.tsx) dan server action (route.ts) WAJIB memakai angka yang
// sama — data Klaim Subsidi 2026 butuh s.d. 20 baris per klaim.
export const REVENUE_FORM_ROWS = 30;
export const CLAIM_STATUSES = [
  "DRAFT", "SUBMITTED", "IN_REVIEW", "REVISION_REQUIRED", "APPROVED", "REJECTED", "COMPLETED",
] as const;
export const CLAIM_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Diajukan",
  IN_REVIEW: "Dalam Verifikasi",
  REVISION_REQUIRED: "Perlu Revisi",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
  COMPLETED: "Selesai",
};
export const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
