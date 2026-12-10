export {todayJakarta} from "./branding";
export function monthLabel(key: string): string {
  return new Date(key + "-01T00:00:00Z").toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export interface MonthGroupBreakdown {
  key:string; reference:string; ordinal:number|null; due:string|null; principal:string;
  reportId:string|null; outdoorPenalty:string|null; indoorPenalty:string|null; appPenalty:string|null;
  brand: string;
  company: string | null;
  buses: number;
  revenue: string;
}

export interface MonthRecapRow {
  key: string;
  label: string;
  contracts: number;
  buses: number;
  revenue: string;
  cumulative:string; year_total:string;revenue_rank:number;
  /** Rincian per grup branding pada bulan ini (untuk baris expand). */
  groups: MonthGroupBreakdown[];
}

export interface BusRecapRow {
  hullNo: string | null;
  route: string | null;
  noPolisi: string;
  busType: string | null;
  active: boolean;
  brandName: string | null;
  startDate: string | null;
  endDate: string | null;
  referenceNo: string | null;
  placementLabel: string | null;
}
