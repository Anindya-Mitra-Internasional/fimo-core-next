import type { BusRecapRow } from "@/lib/laporan";

export interface BusRecapFilter {
  q?: string | null;
  route?: string | null;
  brand?: string | null;
}

const cleanParam = (value?: string | null) => {
  const cleaned = (value ?? "").trim();
  return /^(undefined|null|all|\[object object\])$/i.test(cleaned) ? "" : cleaned;
};

/** Invalid/stale dropdown values are treated as unfiltered for old bookmarked URLs. */
export function normalizeBusRecapFilters(rows: BusRecapRow[], filters: BusRecapFilter): BusRecapFilter {
  const q = cleanParam(filters.q);
  const requestedRoute = cleanParam(filters.route);
  const requestedBrand = cleanParam(filters.brand);
  const route = requestedRoute && rows.some((row) => row.route === requestedRoute) ? requestedRoute : "";
  const brand = requestedBrand && rows.some((row) => row.brandName === requestedBrand) ? requestedBrand : "";
  return { q, route, brand };
}

/** Shared filter for the Rekap Bus table and its PDF export. */
export function filterBusRecap(rows: BusRecapRow[], filters: BusRecapFilter): BusRecapRow[] {
  const normalized = normalizeBusRecapFilters(rows, filters);
  const q = (normalized.q ?? "").toLocaleLowerCase("id-ID");
  const route = normalized.route ?? "";
  const brand = normalized.brand ?? "";
  return rows.filter((row) => {
    const matchesSearch = !q || [row.noPolisi, row.hullNo ?? "", row.route ?? "", row.busType ?? "", row.brandName ?? "", row.referenceNo ?? ""]
      .join(" ")
      .toLocaleLowerCase("id-ID")
      .includes(q);
    return matchesSearch && (!route || row.route === route) && (!brand || row.brandName === brand);
  });
}
