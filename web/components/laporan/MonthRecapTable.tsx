"use client";

import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { formatRupiah } from "@/lib/branding";
import type { MonthRecapRow } from "@/lib/laporan";

/**
 * Tabel Rekap Pendapatan per Bulan (v2.8.2): sortir per kolom,
 * pilihan tampil 5/10/50/semua, dan tiap bulan bisa dibuka (expand)
 * untuk melihat rincian per branding pada bulan itu.
 */
type SortKey = "label" | "contracts" | "buses" | "revenue" | "cumulative";
const PER_OPTIONS = [5, 10, 50] as const;

export function MonthRecapTable({ rows, grandTotal, initialMonth, totalLabel = "Total seluruh periode" }: { rows: MonthRecapRow[]; grandTotal: string; initialMonth?: string; totalLabel?: string }) {
  const [sortKey, setSortKey] = useState<SortKey>("label");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [per, setPer] = useState<number>(10);
  const [page, setPage] = useState(Math.max(1,1+Math.floor(rows.map(r=>r.key).sort().indexOf(initialMonth ?? "")/10)));
  const [open, setOpen] = useState<Set<string>>(new Set(initialMonth?[initialMonth]:[]));

  const sorted = useMemo(() => {
    const arr = [...rows];
    const dir = sortDir === "asc" ? 1 : -1;
    arr.sort((a, b) => {
      if (sortKey === "label") return a.key.localeCompare(b.key) * dir;
      if(sortKey==="revenue") return (a.revenue_rank-b.revenue_rank)*dir;
      if(sortKey==="cumulative") return a.key.localeCompare(b.key)*dir;
      return (a[sortKey] - b[sortKey]) * dir;
    });
    return arr;
  }, [rows, sortKey, sortDir]);

  const effPer = per === -1 ? Math.max(sorted.length, 1) : per;
  const maxPage = Math.max(1, Math.ceil(sorted.length / effPer));
  const curPage = Math.min(page, maxPage);
  const pageRows = sorted.slice((curPage - 1) * effPer, curPage * effPer);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "label" ? "asc" : "desc");
    }
    setPage(1);
  };
  const toggleOpen = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const SortBtn = ({ k, children, align }: { k: SortKey; children: React.ReactNode; align?: "right" }) => (
    <button type="button" className="dt-sort-btn" onClick={() => toggleSort(k)} style={align === "right" ? { marginLeft: "auto" } : undefined}>
      {children}
      <span aria-hidden="true">{sortKey === k ? (sortDir === "asc" ? "▲" : "▼") : "⇅"}</span>
    </button>
  );

  return (
    <>
      <div className="table-scroll laporan-anim income-months">
        <table className="mtable dt-table">
          <thead>
            <tr>
              <th scope="col" style={{ width: 36 }}><span className="sr-only">Buka</span></th>
              <th scope="col">No.</th>
              <th scope="col"><SortBtn k="label">Bulan</SortBtn></th>
              <th scope="col" className="dt-num"><SortBtn k="contracts" align="right">Kontrak Aktif</SortBtn></th>
              <th scope="col" className="dt-num"><SortBtn k="buses" align="right">Bus Terpasang</SortBtn></th>
              <th scope="col" className="dt-num"><SortBtn k="revenue" align="right">Pendapatan Bulan</SortBtn></th>
              <th scope="col" className="dt-num"><SortBtn k="cumulative" align="right">Kumulatif</SortBtn></th><th>Klaim</th>
            </tr>
          </thead>
          <tbody key={`${per}-${curPage}-${sortKey}-${sortDir}`}>
            {pageRows.map((r, i) => {
              const isOpen = open.has(r.key);
              const claimed=r.groups.filter(g=>g.reportId).length;
              return [
                <tr key={r.key} className="dt-row" style={{ animationDelay: `${Math.min(i * 30, 300)}ms` }}>
                  <td className="month-toggle">
                    <button
                      type="button"
                      className="btn ghost small"
                      style={{ padding: "2px 6px" }}
                      onClick={() => toggleOpen(r.key)}
                      aria-expanded={isOpen}
                      aria-label={`Rincian branding ${r.label}`}
                    >
                      <ChevronDown size={14} className={`chev ${isOpen ? "open" : ""}`} />
                    </button>
                  </td>
                  <td className="month-number muted">{(curPage - 1) * effPer + i + 1}</td>
                  <td className="m-main"><strong>{r.label}</strong></td>
                  <td data-label="Kontrak aktif" className="dt-num">{r.contracts}</td>
                  <td data-label="Bus terpasang" className="dt-num">{r.buses}</td>
                  <td data-label="Pendapatan" className="dt-num">{formatRupiah(r.revenue)}</td>
                  <td data-label="Kumulatif" className="dt-num">{formatRupiah(r.cumulative)}</td><td data-label="Klaim">{!r.groups.length ? "—" : claimed===0?"Belum diklaim":claimed===r.groups.length?"Sudah diklaim":`Sebagian · ${claimed}/${r.groups.length}`}</td>
                </tr>,
                isOpen ? (
                  <tr key={r.key + "-detail"} className="dt-expanded-row m-detail">
                    <td colSpan={8} className="lap-expand" style={{ background: "var(--surface-2)", padding: "10px 14px" }}>
                      <div className="small-text" style={{ fontWeight: 600, marginBottom: 6 }}>
                        Rincian per branding — {r.label}
                      </div>
                      <table className="mtable dt-table">
                        <thead>
                          <tr>
                            <th scope="col">Brand</th>
                            <th scope="col">Perusahaan</th>
                            <th scope="col" className="dt-num">Bus</th>
                            <th scope="col" className="dt-num">Pendapatan Bulan Ini</th><th>Klaim</th>
                          </tr>
                        </thead>
                        <tbody>
                          {r.groups.map((g) => (
                            <tr key={g.key}>
                              <td className="m-main"><strong>{g.brand}</strong><div>{g.reference}{g.ordinal && ` · Termin ${g.ordinal} · Jatuh tempo ${g.due}`}</div></td>
                              <td data-label="Perusahaan">{g.company ?? "-"}</td>
                              <td data-label="Bus" className="dt-num">{g.buses}</td>
                              <td data-label="Pendapatan" className="dt-num"><div>{formatRupiah(g.revenue)}{g.ordinal&&g.reportId&&<div>Pokok {formatRupiah(g.principal)} · Denda outdoor {formatRupiah(g.outdoorPenalty)} · indoor {formatRupiah(g.indoorPenalty)}{g.appPenalty && Number(g.appPenalty)>0 && " · App "+formatRupiah(g.appPenalty)}</div>}</div></td>
                              <td data-label="Klaim">{g.reportId?<a href={'/api/branding/income/reports/'+g.reportId}>Sudah diklaim · Lihat laporan</a>:'Belum diklaim'}</td>
                            </tr>
                          ))}
                          {r.groups.length === 0 && (
                            <tr><td colSpan={5} className="muted">Tidak ada rincian.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                ) : null,
              ];
            })}
            {pageRows.length === 0 && (
              <tr><td colSpan={8} className="muted" style={{ textAlign: "center", padding: 18 }}>Belum ada data pendapatan.</td></tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={5}><strong>{totalLabel}</strong></td>
                <td className="dt-num" colSpan={3}><strong>{formatRupiah(grandTotal)}</strong></td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {rows.length > 0 && <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 14px 14px", flexWrap: "wrap" }}>
        <div className="small-text muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>
          Tampil:
          {PER_OPTIONS.map((o) => (
            <button key={o} type="button" className={`btn ghost small${per === o ? " primary" : ""}`} onClick={() => { setPer(o); setPage(1); }}>
              {o}
            </button>
          ))}
          <button type="button" className={`btn ghost small${per === -1 ? " primary" : ""}`} onClick={() => { setPer(-1); setPage(1); }}>
            Semua
          </button>
        </div>
        <div className="small-text muted" style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {curPage > 1 && <button type="button" className="btn ghost small" onClick={() => setPage(curPage - 1)}>← Sebelumnya</button>}
          <span>Halaman {curPage} dari {maxPage} • {sorted.length} bulan</span>
          {curPage < maxPage && <button type="button" className="btn ghost small" onClick={() => setPage(curPage + 1)}>Berikutnya →</button>}
        </div>
      </div>}
    </>
  );
}
