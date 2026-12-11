import {withRequestFeedback} from '@/lib/page-feedback';
import ActionForm from '@/components/ActionForm';
import { Bus } from "lucide-react";
import { busRequest, staffContext, type Bus as BusRecord } from "@/lib/bus";
import { createBus, deleteBus, editBus } from "./actions";
import ConfirmDelete from "@/components/ConfirmDelete";
import { DataTable } from "@/components/datatable/DataTable";
import { TableToolbar } from "@/components/datatable/TableToolbar";
import { TablePagination } from "@/components/datatable/TablePagination";
import { BulkSelection } from "@/components/datatable/BulkSelection";
import { parseTableParams, type DataTableColumn } from "@/components/datatable/types";

const OK: Record<string, string> = {
  "bus-dibuat": "Bus ditambahkan.",
  "bus-diubah": "Bus diperbarui.",
  "bus-dihapus": "Bus dihapus.",
};
const ERR: Record<string, string> = {
  izin: "Anda tidak memiliki izin untuk aksi ini.",
  wajib: "No. polisi wajib diisi.",
  duplikat: "No. polisi sudah terdaftar.",
  gagal: "Operasi gagal.",
  "gagal-hapus": "Bus tidak dapat dihapus karena memiliki riwayat penggunaan.",
};

const SORTABLE: Record<string, string> = {
  no_polisi: "No. polisi", route: "Jalur", hull_no: "No Lambung",
  bus_type: "Tipe", color: "Warna", body_maker: "Karoseri",
};

type BusRow = BusRecord & { __no: number };

async function BusesPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; sort?: string; dir?: string; q?: string; page?: string; per?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await staffContext();
  const canManage = ctx?.permissions.includes("branding.bus.manage") ?? false;
  const parsed = parseTableParams(sp, { defaultSort: "no_polisi", defaultDir: "asc", defaultPer: 25 });
  const sortKey = parsed.sort && Object.hasOwn(SORTABLE, parsed.sort) ? parsed.sort : "no_polisi";
  const state = { ...parsed, sort: sortKey };
  const response = await busRequest();
  if (!response.ok) throw new Error("Gagal membaca armada.");
  const buses: BusRecord[] = await response.json();
  const q = sp.q?.trim().toLowerCase() ?? "";
  const key = sortKey as keyof BusRecord;
  const visibleBuses = buses.filter(b => [b.no_polisi, b.fleet_no, b.hull_no, b.route, b.bus_type,
    b.body_maker, b.color, b.operator, b.media_bus].filter(Boolean).join(" ").toLowerCase().includes(q));
  visibleBuses.sort((a, b) => {
    const left = a[key], right = b[key];
    if (left === right) return a.no_polisi.localeCompare(b.no_polisi);
    if (left === null) return 1;
    if (right === null) return -1;
    return left.localeCompare(right, "id") * (state.dir === "asc" ? 1 : -1);
  });
  const total = visibleBuses.length;
  const maxPage = Math.max(1, Math.ceil(total / state.per));
  const page = Math.min(state.page, maxPage);
  const pageState = { ...state, page };
  const rows: BusRow[] = visibleBuses
    .slice((page - 1) * state.per, page * state.per)
    .map((b, i) => ({ ...b, __no: (page - 1) * state.per + i + 1 }));

  const params: Record<string, string | undefined> = {
    q: sp.q, sort: sortKey, dir: state.dir, per: String(state.per), page: String(page),
  };

  const columns: DataTableColumn<BusRow>[] = [
    { key: "no", header: "No.", render: (b) => <span className="muted">{b.__no}</span> },
    { key: "no_polisi", header: "No. polisi", sortable: true, main: true, render: (b) => <strong>{b.no_polisi}</strong> },
    { key: "route", header: "Jalur", sortable: true, render: (b) => b.route ?? "-" },
    { key: "hull_no", header: "No Lambung", sortable: true, render: (b) => b.hull_no ?? "-" },
    { key: "bus_type", header: "Tipe", sortable: true, hideable: true, render: (b) => b.bus_type ?? "-" },
    { key: "media_bus", header: "Media", hideable: true, render: (b) => b.media_bus ?? "Otomatis" },
    { key: "color", header: "Warna", sortable: true, hideable: true, render: (b) => b.color ?? "-" },
    { key: "body_maker", header: "Karoseri", sortable: true, hideable: true, render: (b) => b.body_maker ?? "-" },
  ];
  if (canManage) {
    columns.push({
      key: "aksi",
      header: "Aksi",
      render: (b) => (
        <details className="aksi">
          <summary className="btn ghost small">Edit / Hapus</summary>
          <ActionForm action={editBus.bind(null, b.id)} style={{ marginTop: 8, minWidth: 260 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <input name="fleet_no" defaultValue={b.fleet_no ?? ""} placeholder="Nomor armada" aria-label="Nomor armada" />
              <input name="hull_no" defaultValue={b.hull_no ?? ""} placeholder="Nomor lambung" aria-label="Nomor lambung" />
              <input name="operator" defaultValue={b.operator ?? ""} placeholder="Operator" aria-label="Operator" />
              <input name="bus_type" defaultValue={b.bus_type ?? ""} placeholder="Tipe bus" />
              <input name="route" defaultValue={b.route ?? ""} placeholder="Jalur" />
              <input name="color" defaultValue={b.color ?? ""} placeholder="Warna" />
              <input name="body_maker" defaultValue={b.body_maker ?? ""} placeholder="Karoseri" />
            </div>
            <select name="media_bus" defaultValue={b.media_bus ?? ""} style={{ marginTop: 8, width: "100%" }} aria-label={`Media pricelist ${b.no_polisi}`}>
              <option value="">Media pricelist: Otomatis</option>
              {b.media_bus && <option value={b.media_bus}>{b.media_bus}</option>}
            </select>
            <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
              <button className="btn small" type="submit">Simpan</button>
            </div>
          </ActionForm>
          <div style={{ marginTop: 6 }}>
            <ConfirmDelete action={deleteBus.bind(null, b.id)} label="Hapus bus" message={`Bus ${b.no_polisi} akan dihapus dari master. Bus yang masih memiliki booking tidak dapat dihapus.`} />
          </div>
        </details>
      ),
    });
  }

  return (
    <>
      {sp.ok && <div className="alert ok">{OK[sp.ok] ?? "Berhasil."}</div>}
      {sp.error && <div className="alert error">{ERR[sp.error] ?? sp.error}</div>}

      {canManage && (
        <div className="card anim-pop" style={{ marginBottom: 16 }}>
          <h3 className="section-title" style={{ marginTop: 0 }}>
            <Bus size={18} /> Tambah bus
          </h3>
          <ActionForm action={createBus}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12 }}>
              <div><label htmlFor="no_polisi">No. polisi *</label><input id="no_polisi" name="no_polisi" required placeholder="AB 7001 AA" /></div>
              <div><label htmlFor="bus_type">Tipe bus</label><input id="bus_type" name="bus_type" placeholder="Bus Besar" /></div>
              <div><label htmlFor="route">Jalur / koridor</label><input id="route" name="route" /></div>
              <div><label htmlFor="color">Warna</label><input id="color" name="color" /></div>
              <div><label htmlFor="body_maker">Karoseri</label><input id="body_maker" name="body_maker" /></div>
            </div>
            <div style={{ marginTop: 12 }}><button className="btn primary" type="submit">Tambah bus</button></div>
          </ActionForm>
        </div>
      )}

      <BulkSelection tableId="buses-table" copyLabel="Salin no. polisi" />
      <div className="card dt-wrap">
        <TableToolbar
          basePath="/branding/buses"
          params={params}
          searchPlaceholder="Cari nopol, nomor lambung, hull, jalur, tipe, karoseri…"
          columns={columns.filter((c) => c.hideable).map((c) => ({ key: c.key, header: c.header }))}
          tableId="buses-table"
        />
        <DataTable
          id="buses-table"
          columns={columns}
          rows={rows}
          rowKey={(b) => b.id}
          basePath="/branding/buses"
          params={params}
          state={pageState}
          selectable
          copyKey={(b) => b.no_polisi}
          emptyState={buses.length === 0 ? "Belum ada data bus. Data armada lama dimuat pada fase ETL." : "Tidak ada bus pada filter ini."}
        />
        <TablePagination basePath="/branding/buses" params={params} state={pageState} total={total} />
      </div>
    </>
  );
}

export default withRequestFeedback(BusesPage);
