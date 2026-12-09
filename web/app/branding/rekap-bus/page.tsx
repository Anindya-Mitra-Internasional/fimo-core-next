import Link from "next/link";
import {apiRequest} from "@/lib/bus";
import { DataTable } from "@/components/datatable/DataTable";
import { TableToolbar } from "@/components/datatable/TableToolbar";
import { tableHref, type DataTableColumn } from "@/components/datatable/types";
import { effectiveStatus } from "@/lib/branding";
import { todayJakarta, type BusRecapRow } from "@/lib/laporan";
import { filterBusRecap, normalizeBusRecapFilters } from "@/lib/bus-recap-filter";
import { ReportExportMenu } from "@/components/laporan/ReportExportMenu";

type Row = BusRecapRow & { __no: number };

const PER_OPTIONS = ["5", "10", "50", "all"] as const;
const SORT_KEYS = ["jalur", "lambung", "status", "nopol", "type", "brand", "awal", "akhir", "ref", "terpasang"] as const;
type SortKey = (typeof SORT_KEYS)[number];

const hullNum = (h: string | null) => {
  const n = Number(h);
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
};
const str = (v: string | null) => v ?? "￿"; // null selalu terakhir saat asc

function sortRows(rows: BusRecapRow[], key: SortKey, dir: "asc" | "desc"): BusRecapRow[] {
  const d = dir === "asc" ? 1 : -1;
  const val = (r: BusRecapRow): string | number => {
    switch (key) {
      case "jalur": return str(r.route);
      case "lambung": return hullNum(r.hullNo);
      case "status": return r.active ? 0 : 1;
      case "nopol": return r.noPolisi;
      case "type": return str(r.busType);
      case "brand": return str(r.brandName);
      case "awal": return str(r.startDate);
      case "akhir": return str(r.endDate);
      case "ref": return str(r.referenceNo);
      case "terpasang": return str(r.placementLabel);
    }
  };
  return [...rows].sort((a, b) => {
    const va = val(a), vb = val(b);
    const cmp = typeof va === "number" && typeof vb === "number"
      ? va - vb
      : String(va).localeCompare(String(vb));
    return cmp * d || a.noPolisi.localeCompare(b.noPolisi);
  });
}

export default async function RekapBusBrandingPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; jalur?: string; brand?: string; page?: string; per?: string; sort?: string; dir?: string }>;
}) {
  const sp = await searchParams;
  const response=await apiRequest('/branding/recap/buses');
  if(!response.ok)throw new Error("Gagal memuat rekap bus.");
  const {rows:all,liveBookingCount}=await response.json() as {rows:BusRecapRow[],liveBookingCount:number};


  const activeFilters = normalizeBusRecapFilters(all, { q: sp.q, route: sp.jalur, brand: sp.brand });
  const filtered = filterBusRecap(all, activeFilters);
  const sort = (SORT_KEYS as readonly string[]).includes(sp.sort ?? "") ? (sp.sort as SortKey) : "lambung";
  const dir = sp.dir === "desc" ? "desc" : "asc";
  const sorted = sortRows(filtered, sort, dir);

  const perParam = (PER_OPTIONS as readonly string[]).includes(sp.per ?? "") ? sp.per! : "10";
  const per = perParam === "all" ? Math.max(sorted.length, 1) : Number(perParam);
  const total = sorted.length;
  const maxPage = Math.max(1, Math.ceil(total / per));
  const page = Math.min(Math.max(1, Number(sp.page) || 1), maxPage);
  const rows: Row[] = sorted
    .slice((page - 1) * per, page * per)
    .map((r, i) => ({ ...r, __no: (page - 1) * per + i + 1 }));
  const params: Record<string, string | undefined> = {
    q: activeFilters.q || undefined, jalur: activeFilters.route || undefined, brand: activeFilters.brand || undefined,
    per: perParam, page: String(page), sort, dir,
  };
  const state = { page, per, sort, dir: dir as "asc" | "desc" };
  const terpasang = all.filter((r) => r.active).length;
  // Rekonsiliasi jumlah bus (Irisan 1, temuan #2 Codex): kartu yang
  // menghitung bus harus menunjukkan cara merekonsiliasinya. Satu bus
  // hanya punya satu booking berjalan dalam satu waktu (booking tumpang
  // tindih ditolak saat dibuat), jadi jumlah booking berjalan harus sama
  // dengan jumlah bus terpasang — selisihnya ditampilkan jujur bila ada.
  const today = todayJakarta();
  const href = (patch: Record<string, string>) => {
    return tableHref("/branding/rekap-bus", params, patch);
  };

  const uniqueOptions = (values: (string | null)[]) => [...new Set(values.filter((value): value is string => Boolean(value?.trim())))].sort((a, b) => a.localeCompare(b, "id-ID", { numeric: true }));
  const filters = [
    { name: "jalur", label: "Jalur", options: [{ value: "", label: "Semua jalur" }, ...uniqueOptions(all.map((row) => row.route)).map((value) => ({ value, label: value }))] },
    { name: "brand", label: "Nama Brand", options: [{ value: "", label: "Semua brand" }, ...uniqueOptions(all.map((row) => row.brandName)).map((value) => ({ value, label: value }))] },
  ];

  const columns: DataTableColumn<Row>[] = [
    { key: "no", header: "No", render: (r) => <span className="muted">{r.__no}</span> },
    { key: "jalur", header: "Jalur", sortable: true, render: (r) => r.route ?? "-" },
    { key: "lambung", header: "No. Lambung", sortable: true, render: (r) => r.hullNo ?? "-" },
    {
      key: "status", header: "Status", sortable: true, main: true,
      render: (r) =>
        r.active ? <span className="pill pill-ok">Berjalan</span> : <span className="pill pill-danger">Tanpa Branding</span>,
    },
    { key: "nopol", header: "No Polisi", sortable: true, render: (r) => <strong>{r.noPolisi}</strong> },
    { key: "type", header: "Type", sortable: true, hideable: true, render: (r) => r.busType ?? "-" },
    { key: "brand", header: "Nama Brand", sortable: true, render: (r) => r.brandName ?? <span className="muted">-</span> },
    { key: "awal", header: "Awal Penayangan", sortable: true, render: (r) => r.startDate ?? <span className="muted">-</span> },
    { key: "akhir", header: "Akhir Penayangan", sortable: true, render: (r) => r.endDate ?? <span className="muted">-</span> },
    { key: "ref", header: "Referensi", sortable: true, render: (r) => (r.referenceNo ? <span className="ref-mono">{r.referenceNo}</span> : <span className="muted">-</span>) },
    { key: "terpasang", header: "Terpasang", sortable: true, render: (r) => r.placementLabel ?? <span className="muted">-</span> },
  ];

  return (
    <div className="card dt-wrap laporan-anim">
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: "14px 14px 0", flexWrap: "wrap" }}>
        <div>
          <h3 style={{ margin: 0 }}>Rekap Bus Branding</h3>
          <p className="muted small-text" style={{ margin: "4px 0 6px" }}>
            Status live seluruh armada per {todayJakarta()}: {all.length} bus, {terpasang} sedang terpasang branding,
            {all.length - terpasang} tanpa branding.
          </p>
        </div>
        <ReportExportMenu href={tableHref("/api/branding/recap/buses/export", { q: activeFilters.q ?? undefined, jalur: activeFilters.route ?? undefined, brand: activeFilters.brand ?? undefined }, {})} />
      </div>
      <div className="active-filters" role="status">
        <span>Rekonsiliasi:</span>
        <span><strong>{terpasang}</strong> bus terpasang hari ini berasal dari <strong>{liveBookingCount}</strong> booking berjalan.</span>
        <span>Satu bus hanya punya satu booking berjalan dalam satu waktu, jadi kedua angka harus sama.</span>
        {liveBookingCount !== terpasang && <span className="chip">Selisih {Math.abs(liveBookingCount - terpasang)} — periksa data</span>}
        <Link href={`/branding/bookings?start=${today}&end=${today}`}>Lihat booking berjalan</Link>
      </div>
      <TableToolbar basePath="/branding/rekap-bus" params={params} filters={filters} className="rekap-bus-toolbar" searchPlaceholder="Cari nopol, lambung, referensi…" tableId="rekap-bus-table" />
      <DataTable
        id="rekap-bus-table"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.noPolisi}
        basePath="/branding/rekap-bus"
        params={params}
        state={state}
        emptyState="Tidak ada bus yang cocok."
      />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 14px 14px", flexWrap: "wrap" }}>
        <div className="small-text muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>
          Tampil:
          {PER_OPTIONS.map((o) => (
            <Link key={o} className={`btn ghost small${perParam === o ? " primary" : ""}`} href={href({ per: o, page: "1" })}>
              {o === "all" ? "Semua" : o}
            </Link>
          ))}
        </div>
        <div className="small-text muted" style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {page > 1 && <Link className="btn ghost small" href={href({ page: String(page - 1) })}>← Sebelumnya</Link>}
          <span>Halaman {page} dari {maxPage} • {total} bus</span>
          {page < maxPage && <Link className="btn ghost small" href={href({ page: String(page + 1) })}>Berikutnya →</Link>}
        </div>
      </div>
    </div>
  );
}