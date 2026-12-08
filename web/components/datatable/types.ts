import type { ReactNode } from "react";

/**
 * Fondasi DataTable enterprise FIMO (Gelombang 0).
 * Prinsip: state tabel hidup di URL (q, filter, sort, page, per) dan data
 * dirender server component — pagination/sorting/filtering terjadi di
 * server, komponen ini murni presentasi + navigasi.
 */

export interface DataTableColumn<Row> {
  key: string;
  header: string;
  sortable?: boolean;
  align?: "left" | "right" | "center";
  hideable?: boolean;
  /** Kolom utama kartu mobile (kelas .m-main). Default: kolom pertama. */
  main?: boolean;
  /** Label untuk kartu mobile (.mtable memakai data-label). */
  mobileLabel?: string;
  render: (row: Row) => ReactNode;
}

export interface TableQueryState {
  page: number;
  per: number;
  sort?: string;
  dir: "asc" | "desc";
}

export const PER_PAGE_OPTIONS = [10, 25, 50, 100] as const;

export function parseTableParams(
  sp: Record<string, string | undefined>,
  opts?: { defaultSort?: string; defaultDir?: "asc" | "desc"; defaultPer?: number },
): TableQueryState {
  const perRaw = Number(sp.per);
  const per = (PER_PAGE_OPTIONS as readonly number[]).includes(perRaw) ? perRaw : (opts?.defaultPer ?? 25);
  const pageRaw = Number(sp.page);
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? Math.floor(pageRaw) : 1;
  return {
    page,
    per,
    sort: sp.sort || opts?.defaultSort,
    dir: sp.dir === "asc" ? "asc" : sp.dir === "desc" ? "desc" : (opts?.defaultDir ?? "desc"),
  };
}

/** Bangun href tabel dari parameter saat ini + patch; nilai kosong/undefined dibuang. */
export function tableHref(
  basePath: string,
  current: Record<string, string | undefined>,
  patch: Record<string, string | number | undefined>,
): string {
  const merged: Record<string, string> = {};
  for (const [k, v] of Object.entries(current)) if (v) merged[k] = v;
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === "") delete merged[k];
    else merged[k] = String(v);
  }
  const qs = new URLSearchParams(merged).toString();
  return qs ? `${basePath}?${qs}` : basePath;
}
