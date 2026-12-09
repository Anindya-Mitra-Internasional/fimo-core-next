export type MetricTone = "green" | "blue" | "amber" | "violet" | "teal" | "red" | "slate";

export type MetricKey =
  | "armada"
  | "bookingAktif"
  | "revenueBranding"
  | "okupansi"
  | "penempatan"
  | "totalKlaim"
  | "inReview"
  | "disetujuiCount"
  | "perluRevisi"
  | "subsidiDiajukan"
  | "subsidiDisetujui";

/** Peta warna tetap per metrik (D2: KPI multi-warna, satu metrik = satu
 *  warna di Dashboard Utama dan kedua overview). */
export const METRIC_TONES: Record<MetricKey, MetricTone> = {
  armada: "green",
  bookingAktif: "blue",
  revenueBranding: "violet",
  okupansi: "amber",
  penempatan: "teal",
  totalKlaim: "blue",
  inReview: "amber",
  disetujuiCount: "green",
  perluRevisi: "red",
  subsidiDiajukan: "violet",
  subsidiDisetujui: "teal",
};

