export const PLACEMENTS = {
  "FULL_BODY": "Full Body",
  "SIDE_BODY": "Side Body",
  "LEFT_BODY": "Left Body",
  "RIGHT_BODY": "Right Body",
  "BACK_BODY": "Back Body",
  "HANDGRIP": "Handgrip",
  "SEAT_COVER": "Cover Kursi",
  "ACRYLIC_CENTER": "Akrilik Tengah",
  "ACRYLIC_DRIVER": "Akrilik Belakang Pengemudi",
  "CEILING_PANEL": "Ceiling Panel"
} as const;
export type Placement = keyof typeof PLACEMENTS;

export const BOOKING_STATUSES = ["BOOKING", "PROSES", "BERJALAN", "SELESAI"] as const;

/** Status mayoritas dari hitungan per status efektif; seri → stage
 *  paling awal (BOOKING < PROSES < BERJALAN < SELESAI). */
export function majorityStatus(counts: Record<string, number>): string {
  let best = "BOOKING";
  let bestN = -1;
  for (const s of BOOKING_STATUSES) {
    const n = counts[s] ?? 0;
    if (n > bestN) {
      best = s;
      bestN = n;
    }
  }
  return best;
}

/** Rincian status per bus untuk kartu grup, mis. "24 BERJALAN, 5 PROSES"
 *  (status berurutan stage, yang jumlahnya 0 tidak ditampilkan). */
export function formatStatusBreakdown(counts: Record<string, number>): string {
  const parts: string[] = [];
  for (const s of BOOKING_STATUSES) {
    const n = counts[s] ?? 0;
    if (n > 0) parts.push(`${n} ${s}`);
  }
  return parts.join(", ") || "-";
}

export function effectiveStatus(status: string, endDate: string): string {
  const dateParts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => dateParts.find((value) => value.type === type)?.value ?? "";
  const today = part("year") + "-" + part("month") + "-" + part("day");
  if (status === "SELESAI" || endDate < today) return "SELESAI";
  return status;
}


export function todayJakarta() {
  return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Jakarta"}).format(new Date());
}
export function formatRupiah(value:string|null|undefined) {
  if (value==null) return "-";
  const formatter=new Intl.NumberFormat("id-ID",{maximumFractionDigits:0});
  return "Rp "+(formatter.format as (value:string)=>string)(value);
}
export interface GroupLastEdit {by:string|null;at:string;kind:"Booking"|"Nego"}
export interface TotalAdjustment {ratio:string; percent:string; reason:string; adjusted_total:string; created_by_name:string; created_at:string}
export const DOC_TYPES = ["PKS", "ADDENDUM", "INVOICE", "BUKTI_TRANSFER", "KWITANSI", "FAKTUR_PAJAK", "MOCKUP", "LAINNYA"] as const;
export const DOC_LABELS: Record<string, string> = {
  PKS: "PKS",
  ADDENDUM: "PKS Adendum",
  INVOICE: "Invoice",
  BUKTI_TRANSFER: "Bukti Transfer",
  KWITANSI: "Kwitansi",
  FAKTUR_PAJAK: "Faktur Pajak",
  MOCKUP: "Mockup Approval",
  LAINNYA: "Lain-lain",
};
