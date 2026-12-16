"use client";
import ActionForm from '@/components/ActionForm';


import { useAppearance } from "../Appearance";
import CampaignCards from "./CampaignCards";
import { ArrowDownWideNarrow, ArrowUpWideNarrow, LayoutGrid, Table2 } from "lucide-react";
import { Fragment, useRef, useState } from "react";
import Link from "next/link";
import { effectiveStatus, formatRupiah, PLACEMENTS } from "@/lib/branding";
import { editBooking, deleteBooking, groupStatus } from "@/app/branding/bookings/actions";
import ConfirmDelete from "@/components/ConfirmDelete";
import OverrideTotalModal from "@/components/dashboard/OverrideTotalModal";
import AddBusModal from "@/components/dashboard/AddBusModal";
import type { TotalAdjustment } from "@/lib/branding";
import type { GroupLastEdit } from "@/lib/branding";
import BrandingLetterDownload from "@/components/dashboard/BrandingLetterDownload";
import { BrandingStatusBadge } from "@/components/datatable/StatusBadge";

/** Format WIB "24 Nov 2026 14:09" (bulan singkat id-ID, jam pakai ":"). */
function fmtWib(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return `${date} ${time}`;
}

export interface BrandingTransactionRow {
  id: string;
  bus_id: string;
  transaction_id?: string;
  reference_no: string | null;
  brand_name: string;
  company_name: string | null;
  placement: string;
  start_date: string;
  end_date: string;
  booking_date?: string | null;
  status: string;
  notes?: string | null;
  group_total:string; original_total:string; total_rank:number; adjustment:TotalAdjustment|null; last_edit:GroupLastEdit;
  pricing_snapshot: { basePrice?: string; ppn?: string; totalWithPpn?: string } | null;
  updated_at?: string | null;
  updated_by?: string | null;
  bus_no_polisi_snapshot?: string | null;
  bus_fleet_no_snapshot?: string | null;
  bus_hull_no_snapshot?: string | null;
  bus_route_snapshot?: string | null;
  bus_type_snapshot?: string | null;
  bus_snapshot_at?: string | null;
  branding_buses: { id: string; no_polisi: string; fleet_no?: string | null; hull_no: string | null; route?: string | null; bus_type?: string | null } | null;
}

export interface BrandingBusOption {
  id: string;
  no_polisi: string;
  hull_no: string | null;
  bus_type: string | null;
  route: string | null;
}

const STATUSES = ["BOOKING", "PROSES", "BERJALAN", "SELESAI"];

type GroupSortKey = "ref" | "brand" | "buses" | "period" | "status" | "total" | "activity";

export default function BrandingTransactionTable({
  rows, buses, canManage, history = false, adjustments = {}, canOverride = false, canAddBus = false, canManageLetters = false, lastEdit = {},
}: {
  rows: BrandingTransactionRow[];
  buses: BrandingBusOption[];
  canManage: boolean;
  history?: boolean;
  adjustments?: Record<string, TotalAdjustment>;
  canOverride?: boolean;
  canAddBus?: boolean;
  canManageLetters?: boolean;
  lastEdit?: Record<string, GroupLastEdit>;
}) {
  const { classic } = useAppearance();
  // Pilihan manual berlaku untuk gaya itu saja. Tabel yang sudah dibuka tetap
  // terpasang agar input tiap armada tidak hilang saat pratinjau atau batal.
  const [views, setViews] = useState<Partial<Record<"classic" | "ux2", boolean>>>({});
  const style = classic ? "classic" : "ux2";
  const cards = views[style] ?? (!classic && !history);
  const setCards = (next: boolean) => setViews(current => ({ ...current, [style]: next }));
  const [tableMounted, setTableMounted] = useState(!cards);
  const target = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  // Default: terakhir diedit dulu (v2.8.12) — tetap bisa diubah user lewat klik header.
  const [sort, setSort] = useState<{ key: GroupSortKey; dir: 1 | -1 }>({ key: "activity", dir: -1 });
  const [addBusKey, setAddBusKey] = useState<string | null>(null);
  const toggleSort = (key: GroupSortKey) =>
    setSort((prev) => (prev?.key === key ? { key, dir: prev.dir === 1 ? -1 : 1 } : { key, dir: 1 }));
  const sortMark = (key: GroupSortKey) => (sort?.key === key ? (sort.dir === 1 ? " ↑" : " ↓") : "");
  const toggleGroup = (key: string) => {
    setTableMounted(true);
    if (expanded !== key) setMountedKeys((prev) => new Set(prev).add(key));
    setExpanded(expanded === key ? null : key);
  };
  // Isi detail per grup (form edit per bus) berat — render hanya setelah grup
  // pertama kali dibuka, lalu tetap ter-mount agar animasi tutup halus.
  // Tanpa ini halaman Bookings mengantar 1,4 MB HTML (audit 23 Nov 2026).
  const [mountedKeys, setMountedKeys] = useState<ReadonlySet<string>>(new Set());
  const [overrideKey, setOverrideKey] = useState<string | null>(null);
  const groups = new Map<string, BrandingTransactionRow[]>();
  for (const row of rows) {
    const key = row.transaction_id || row.reference_no || ("TANPA-REFERENSI-" + row.id);
    const bucket = groups.get(key);
    if (bucket) bucket.push(row);
    else groups.set(key, [row]);
  }
  const grouped = [...groups.entries()].map(([key, members]) => {
    const first = members[0];
    const attributes = new Set(members.map((row) =>
      [row.company_name?.trim().toLocaleLowerCase("id-ID") ?? "", row.brand_name.trim().toLocaleLowerCase("id-ID"), row.start_date, row.end_date].join("|"),
    ));
    const statuses = new Set(members.map((row) => effectiveStatus(row.status, row.end_date)));
    const status = [...statuses].every((value) => value === "SELESAI")
      ? "SELESAI" : statuses.size === 1 ? [...statuses][0] : "BERAGAM";
    return {
      key, transactionId: first.transaction_id, members, attributes, status, hasCompletedMember: statuses.has("SELESAI"),
      total: first.group_total,
      totalBuses: new Set(members.map((row) => row.bus_id)).size,
      placements: [...new Set(members.map((row) => PLACEMENTS[row.placement as keyof typeof PLACEMENTS] ?? row.placement))],
      first,
    };
  });
  if (sort) {
    const val = (g: (typeof grouped)[number]): string | number => {
      switch (sort.key) {
        case "ref": return g.first.reference_no ?? "";
        case "brand": return g.first.brand_name.toLocaleLowerCase("id-ID");
        case "buses": return g.totalBuses;
        case "period": return g.first.start_date;
        case "status": return g.status;
        case "total": return g.first.total_rank;
        case "activity": { const e = lastEdit[g.key]; return e ? Date.parse(e.at) || 0 : 0; }
      }
    };
    grouped.sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      const cmp = typeof va === "number" && typeof vb === "number"
        ? va - vb
        : String(va).localeCompare(String(vb), "id-ID");
      return cmp * sort.dir;
    });
  }

  const showTable = (key?: string) => {
    setTableMounted(true);
    setCards(false);
    if (key) {
      setMountedKeys(prev => new Set(prev).add(key));
      setExpanded(key);
      requestAnimationFrame(() => {
        target.current?.focus({ preventScroll: true });
        target.current?.scrollIntoView({ block: "center", inline: "nearest" });
      });
    }
  };
  const sortLabels: Record<GroupSortKey, string> = {
    activity: "Aktivitas", brand: "Brand", ref: "Referensi", buses: "Armada",
    period: "Periode", status: "Status", total: "Total",
  };
  return <div className="campaigns">
    {grouped.length > 0 && <div className="view-toolbar">
      <div className="view-switch" role="group" aria-label="Tampilan transaksi">
        <button type="button" aria-pressed={cards} onClick={() => setCards(true)}><LayoutGrid size={16} /><span>Kartu</span></button>
        <button type="button" aria-pressed={!cards} onClick={() => showTable()}><Table2 size={16} /><span>Tabel</span></button>
      </div>
      <div className="view-sort">
        <select aria-label="Urutkan transaksi" value={sort.key}
          onChange={e => setSort({ key: e.target.value as GroupSortKey, dir: e.target.value === "activity" ? -1 : 1 })}>
          {Object.entries(sortLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button type="button" aria-label={sort.dir === 1 ? "Urutkan menurun" : "Urutkan menaik"} onClick={() => toggleSort(sort.key)}>
          {sort.dir === 1 ? <ArrowUpWideNarrow size={18} /> : <ArrowDownWideNarrow size={18} />}
        </button>
      </div>
    </div>}
    {cards && !!grouped.length && <CampaignCards groups={grouped} history={history} onManage={showTable} />}
    {(tableMounted || !cards || !grouped.length) && <div hidden={cards && !!grouped.length} className="card table-scroll branding-transaction-table" style={{ padding: 6 }}>
    <table className="mtable dt-table">
      <thead><tr>
        <th><button type="button" className="dt-sort-btn" onClick={() => toggleSort("ref")}>Nomor Referensi Brand{sortMark("ref")}</button></th>
        <th><button type="button" className="dt-sort-btn" onClick={() => toggleSort("buses")}>Total Bus{sortMark("buses")}</button></th>
        <th>Penempatan</th>
        <th><button type="button" className="dt-sort-btn" onClick={() => toggleSort("period")}>Periode{sortMark("period")}</button></th>
        <th><button type="button" className="dt-sort-btn" onClick={() => toggleSort("status")}>Status{sortMark("status")}</button></th>
        <th><button type="button" className="dt-sort-btn" onClick={() => toggleSort("total")}>Total (PPN){sortMark("total")}</button></th>
        <th>Surat</th><th>Aksi</th>
        <th><button type="button" className="dt-sort-btn" onClick={() => toggleSort("activity")}>Terakhir Diubah{sortMark("activity")}</button></th>
      </tr></thead>
      <tbody>
        {grouped.map((group) => <Fragment key={group.key}>
          <tr className="row-clickable" onClick={(e) => {
            if ((e.target as HTMLElement).closest("button, a, select, input, textarea, form, summary, details")) return;
            toggleGroup(group.key);
          }}>
            <td className="m-main"><strong className="ref-mono">{group.first.reference_no ?? "Tanpa referensi"}</strong>
              <div className="muted small-text">{group.first.brand_name}{group.first.company_name ? " · " + group.first.company_name : ""}</div>
              {group.attributes.size > 1 && <span className="tag">Atribut referensi konflik</span>}
            </td>
            <td data-label="Total Bus">{group.totalBuses}</td>
            <td data-label="Penempatan">{group.placements.length === 1 ? group.placements[0] : "Beragam: " + group.placements.join(", ")}</td>
            <td data-label="Periode" className="small-text">{group.attributes.size === 1 ? group.first.start_date + " → " + group.first.end_date : "Periksa detail"}</td>
            <td data-label="Status"><BrandingStatusBadge status={group.status} /></td>
            <td data-label="Total (PPN)">{formatRupiah(group.total)}
              {(() => { const adj = adjustments[group.key]; if (!adj) return null; return <div className="muted small-text">dari {formatRupiah(group.first.original_total)} · <span className="tag on">Nego {adj.percent.startsWith("-") || /^0/.test(adj.percent) ? "" : "+"}{adj.percent.replace(".",",")}%</span></div>; })()}
            </td>
            <td data-label="Surat"><div className="branding-reference-global-actions">
              {group.transactionId ? <>
                <BrandingLetterDownload transactionId={group.transactionId} kind="penawaran" />
                <BrandingLetterDownload transactionId={group.transactionId} kind="konfirmasi" />
                {canManageLetters && group.first.reference_no && <Link className="btn ghost small" href={`/branding/surat-berakhir?ref=${encodeURIComponent(group.first.reference_no)}&end=${encodeURIComponent(group.first.end_date)}`}>Masa berakhir</Link>}
              </> : <span className="muted small-text">—</span>}
            </div></td>
            <td className="m-actions"><div className="branding-reference-global-actions">
              <button className="btn ghost small" type="button" ref={expanded === group.key ? target : null} aria-expanded={expanded === group.key} onClick={() => { if (expanded !== group.key) setMountedKeys((prev) => new Set(prev).add(group.key)); setExpanded(expanded === group.key ? null : group.key); }}>
                {expanded === group.key ? "Tutup" : `Detail (${group.totalBuses} bus)`}
              </button>
              {canOverride && !history && <button className="btn ghost small" type="button" onClick={() => setOverrideKey(group.key)}>
                {adjustments[group.key] ? "Ubah Nego" : "Override Total"}
              </button>}
              {canManage && !history && group.transactionId && !group.hasCompletedMember && <ActionForm action={groupStatus.bind(null,group.transactionId)} className="inline-form">
                <select name="status" aria-label={`Status referensi ${group.first.reference_no ?? ""}`} defaultValue={STATUSES.some((value) => value === group.status) ? group.status : "PROSES"}>
                  {STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
                <button className="btn ghost small" type="submit">Terapkan ke semua bus</button>
              </ActionForm>}
            </div></td>
            <td data-label="Terakhir Diubah" className="small-text">{(() => { const e = lastEdit[group.key]; if (!e) return <span className="muted">—</span>; return <><div>{e.by ?? "—"} • {fmtWib(e.at)}</div><div className="muted small-text">{e.kind}</div></>; })()}</td>
          </tr>
          {<tr key={`${group.key}-detail`} className={`branding-reference-expanded-row m-detail acc-row${expanded === group.key ? " is-open" : ""}`} aria-hidden={expanded !== group.key} inert={expanded !== group.key}>
            <td colSpan={9}><div className="acc-panel"><div className="acc-inner">{mountedKeys.has(group.key) && <div className="branding-reference-members">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <span>
                  {canAddBus && !history && group.transactionId && (
                    <button className="btn ghost small" type="button" onClick={() => setAddBusKey(group.key)}>Tambah Bus</button>
                  )}
                </span>
                <Link href={`/branding/documents#dok-${group.key}`} className="btn ghost small">Dokumen administrasi referensi ini</Link>
              </div>
              {group.members.map((row) => {
                const hasSnapshot = Boolean(row.bus_snapshot_at);
                const noPolisi = hasSnapshot ? row.bus_no_polisi_snapshot : row.bus_no_polisi_snapshot ?? row.branding_buses?.no_polisi;
                const fleetNo = hasSnapshot ? row.bus_fleet_no_snapshot : row.bus_fleet_no_snapshot ?? row.branding_buses?.fleet_no;
                const hullNo = hasSnapshot ? row.bus_hull_no_snapshot : row.bus_hull_no_snapshot ?? row.branding_buses?.hull_no;
                const route = hasSnapshot ? row.bus_route_snapshot : row.bus_route_snapshot ?? row.branding_buses?.route;
                const busType = hasSnapshot ? row.bus_type_snapshot : row.bus_type_snapshot ?? row.branding_buses?.bus_type;
                return <section className="branding-reference-member" key={row.id}>
                  <div className="branding-reference-bus">
                    <strong>{noPolisi || (hasSnapshot ? "—" : "Bus tidak ditemukan")}</strong>
                    <span>Nomor armada: {fleetNo || "—"}</span><span>Lambung: {hullNo || "—"}</span>
                    <span>Jalur: {route || "—"}</span><span>Tipe: {busType || "—"}</span>
                    <span>Company: {row.company_name || "Tidak tercatat"}</span><span>Brand: {row.brand_name}</span>
                    <span>Penempatan: {PLACEMENTS[row.placement as keyof typeof PLACEMENTS] ?? row.placement}</span>
                    <span>Periode: {row.start_date} → {row.end_date}</span><span>Status operasional: Belum tercatat</span>
                    <span>Status branding: {effectiveStatus(row.status, row.end_date)}</span>
                  </div>
                  {canManage && !history && effectiveStatus(row.status, row.end_date) !== "SELESAI" && <div className="branding-reference-actions">
                    <details>
                      <summary className="small-text" style={{ cursor: "pointer" }}>Edit lengkap</summary>
                      <ActionForm action={editBooking.bind(null,row.id)} style={{ marginTop: 8 }}>
                        <div className="branding-member-edit-grid">
                          <select name="bus_id" defaultValue={row.branding_buses?.id ?? ""} required>{buses.map((bus) => <option key={bus.id} value={bus.id}>{bus.no_polisi}</option>)}</select>
                          <select name="placement" defaultValue={row.placement}>{Object.entries(PLACEMENTS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select>
                          <input name="brand_name" defaultValue={row.brand_name} required />
                          <input name="company_name" defaultValue={row.company_name ?? ""} placeholder="Nama PT" />
                          <input name="booking_date" type="date" defaultValue={row.booking_date ?? ""} />
                          <input name="start_date" type="date" defaultValue={row.start_date} required />
                          <input name="end_date" type="date" defaultValue={row.end_date} required />
                          <input name="notes" defaultValue={row.notes ?? ""} placeholder="Keterangan" />
                        </div>
                        <button className="btn small" type="submit" style={{ marginTop: 8 }}>Simpan perubahan</button>
                      </ActionForm>
                    </details>
                    <ConfirmDelete action={deleteBooking.bind(null,row.id)} fields={{ _action: "delete" }} message={`Booking ${row.brand_name} di bus ${noPolisi ?? ""} akan dihapus permanen dari daftar.`} />
                  </div>}
                </section>;
              })}
            </div>}</div></div></td>
          </tr>}
        </Fragment>)}
        {grouped.length === 0 && <tr className="m-empty"><td colSpan={9} className="muted">{history ? "Belum ada history branding." : "Belum ada transaksi branding."}</td></tr>}
      </tbody>
    </table></div>}
    {addBusKey && (() => {
      const g = grouped.find((x) => x.key === addBusKey);
      if (!g || !g.transactionId) return null;
      return (
        <AddBusModal
          transactionId={g.transactionId}
          label={`${g.first.reference_no ?? "Tanpa referensi"} · ${g.first.brand_name}${g.first.company_name ? " · " + g.first.company_name : ""}`}
          startDate={g.first.start_date}
          endDate={g.first.end_date}
          defaultPlacement={g.first.placement}
          onClose={() => setAddBusKey(null)}
        />
      );
    })()}
    {overrideKey && (() => {
      const g = grouped.find((x) => x.key === overrideKey);
      if (!g) return null;
      const adj = adjustments[overrideKey] ?? null;
      const original = g.first.original_total;
      return (
        <OverrideTotalModal
          groupKey={overrideKey}
          label={`${g.first.reference_no ?? "Tanpa referensi"} · ${g.first.brand_name}${g.first.company_name ? " · " + g.first.company_name : ""}`}
          originalTotal={original} currentEffective={g.total}
          active={adj}
          onClose={() => setOverrideKey(null)}
        />
      );
    })()}
  </div>;
}
