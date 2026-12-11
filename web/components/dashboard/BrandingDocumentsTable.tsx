"use client";
import ActionForm from '@/components/ActionForm';


// Tabel Dokumen Administrasi Branding — satu baris per grup transaksi
// (Nomor Referensi yang sama dengan History/Bookings), diperluas berisi
// slot unggah dokumen administrasi klien. Grup dan record administrasi
// dicocokkan server-side (brand + PT); record tanpa booking tetap tampil
// sebagai baris tersendiri agar tidak ada data yang hilang dari halaman.
import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { FileCheck2, FileX2, Upload } from "lucide-react";
import { DOC_LABELS, DOC_TYPES } from "@/lib/branding";
import {upload, remove} from "@/app/branding/documents/actions";
import ConfirmDelete from "@/components/ConfirmDelete";
import { BrandingStatusBadge, StatusBadge } from "@/components/datatable/StatusBadge";

export interface DocSlot {
  id: string;
  fileName: string | null;
  storagePath: string | null;
}

export interface DocGroup {
  key: string;
  referenceNo: string | null;
  brandName: string;
  companyName: string | null;
  startDate: string | null;
  endDate: string | null;
  status: string | null;
  busCount: number | null;
  recordId: string | null;
  docs: Record<string, DocSlot | null>;
}

export default function BrandingDocumentsTable({
  groups,
  canManage,
}: {
  groups: DocGroup[];
  canManage: boolean;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [sort, setSort] = useState<{ key: "ref" | "period" | "status" | "buses" | "filled"; dir: 1 | -1 } | null>(null);
  const toggleSort = (key: "ref" | "period" | "status" | "buses" | "filled") =>
    setSort((prev) => (prev?.key === key ? { key, dir: prev.dir === 1 ? -1 : 1 } : { key, dir: 1 }));
  const sortMark = (key: string) => (sort?.key === key ? (sort.dir === 1 ? " ↑" : " ↓") : "");
  const toggleGroup = (key: string) => {
    if (expanded !== key) mount(key);
    setExpanded(expanded === key ? null : key);
  };
  const filledOf = (g: DocGroup) => DOC_TYPES.filter((t) => g.docs[t]?.storagePath).length;
  const sortedGroups = sort
    ? [...groups].sort((a, b) => {
        const val = (g: DocGroup): string | number => {
          switch (sort.key) {
            case "ref": return g.referenceNo ?? "";
            case "period": return g.startDate ?? "";
            case "status": return g.status ?? "";
            case "buses": return g.busCount ?? 0;
            case "filled": return filledOf(g);
          }
        };
        const va = val(a);
        const vb = val(b);
        const cmp = typeof va === "number" && typeof vb === "number"
          ? va - vb
          : String(va).localeCompare(String(vb), "id-ID");
        return cmp * sort.dir;
      })
    : groups;
  // Slot unggah per grup berat — render hanya setelah grup pertama kali
  // dibuka, lalu tetap ter-mount agar animasi tutup halus (audit 23 Nov).
  const [mountedKeys, setMountedKeys] = useState<ReadonlySet<string>>(new Set());
  const mount = (key: string) => setMountedKeys((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));

  // Tautan dari tabel transaksi (Bookings/History): #dok-<kunci grup>
  // membuka grup yang sama di sini — dua halaman berbagi kunci referensi.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith("#dok-")) return;
    const key = decodeURIComponent(hash.slice("#dok-".length));
    if (!groups.some((g) => g.key === key)) return;
    mount(key);
    setExpanded(key);
    requestAnimationFrame(() => {
      document.getElementById(`dok-${key}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="card table-scroll" style={{ padding: 6 }}>
      <table className="mtable dt-table">
        <thead>
          <tr>
            <th><button type="button" className="dt-sort-btn" onClick={() => toggleSort("ref")}>Nomor Referensi Brand{sortMark("ref")}</button></th>
            <th><button type="button" className="dt-sort-btn" onClick={() => toggleSort("period")}>Periode{sortMark("period")}</button></th>
            <th><button type="button" className="dt-sort-btn" onClick={() => toggleSort("status")}>Status{sortMark("status")}</button></th>
            <th><button type="button" className="dt-sort-btn" onClick={() => toggleSort("buses")}>Total Bus{sortMark("buses")}</button></th>
            <th><button type="button" className="dt-sort-btn" onClick={() => toggleSort("filled")}>Kelengkapan{sortMark("filled")}</button></th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          {sortedGroups.map((g) => {
            const filled = DOC_TYPES.filter((t) => g.docs[t]?.storagePath).length;
            const open = expanded === g.key;
            const recordId = g.recordId;
            return (
              <Fragment key={g.key}>
                <tr id={`dok-${g.key}`} className="row-clickable" onClick={(e) => {
                  if ((e.target as HTMLElement).closest("button, a, select, input, textarea, form, summary, details")) return;
                  toggleGroup(g.key);
                }}>
                  <td className="m-main">
                    <strong className="ref-mono">{g.referenceNo ?? "Tanpa referensi"}</strong>
                    <div className="muted small-text">
                      {g.brandName}
                      {g.companyName ? " · " + g.companyName : ""}
                    </div>
                    {!g.recordId && <span className="tag">Record administrasi belum dibuat</span>}
                  </td>
                  <td data-label="Periode" className="small-text">
                    {g.startDate && g.endDate ? `${g.startDate} → ${g.endDate}` : "—"}
                  </td>
                  <td data-label="Status">
                    {g.status ? <BrandingStatusBadge status={g.status} /> : "—"}
                  </td>
                  <td data-label="Total Bus">{g.busCount ?? "—"}</td>
                  <td data-label="Kelengkapan">
                    <StatusBadge tone={filled === 5 ? "ok" : filled > 0 ? "warn" : "neutral"}>
                      {filled}/5 dokumen
                    </StatusBadge>
                  </td>
                  <td className="m-actions">
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        className="btn ghost small"
                        type="button"
                        aria-expanded={open}
                        onClick={() => { if (!open) mount(g.key); setExpanded(open ? null : g.key); }}
                      >
                        {open ? "Tutup" : "Dokumen"}
                      </button>
                      {g.referenceNo && (
                        <Link className="btn ghost small" href={`/branding/bookings?ref=${encodeURIComponent(g.referenceNo)}`}>
                          Lihat transaksi
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
                <tr className={`branding-reference-expanded-row m-detail acc-row${open ? " is-open" : ""}`} aria-hidden={!open}>
                  <td colSpan={6}>
                    <div className="acc-panel">
                      <div className="acc-inner">
                        {mountedKeys.has(g.key) && (
                        <div style={{ padding: "12px 14px 14px" }}>
                          <>
                            <div
                              style={{
                                display: "grid",
                                gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))",
                                gap: 10,
                              }}
                            >
                              {DOC_TYPES.map((t) => {
                                const d = g.docs[t];
                                const isFilled = Boolean(d?.storagePath);
                                return (
                                  <div key={t} style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 10, background: "var(--surface)" }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: 7, fontWeight: 600, fontSize: 13.5 }}>
                                      {isFilled ? (
                                        <FileCheck2 size={15} color="var(--primary)" />
                                      ) : (
                                        <FileX2 size={15} color="var(--muted)" />
                                      )}
                                      {DOC_LABELS[t]}
                                    </div>
                                    {isFilled ? (
                                      <div className="small-text" style={{ marginTop: 5 }}>
                                        <a
                                          href={`/api/branding/documents/${d!.id}/content`}
                                          target="_blank"
                                          rel="noreferrer"
                                        >
                                          {d!.fileName}
                                        </a>
                                        {canManage && (
                                          <span style={{ marginLeft: 8 }}>
                                            <ConfirmDelete
                                              action={remove.bind(null,d!.id)}
                                              message={`File ${d!.fileName ?? "dokumen"} akan dihapus dari penyimpanan.`}
                                            />
                                          </span>
                                        )}
                                      </div>
                                    ) : canManage ? (
                                      <ActionForm

                                        action={upload}

                                        style={{ marginTop: 6, display: "flex", gap: 6 }}
                                      >
                                        <input type="hidden" name="_action" value="upload" />
                                        {recordId ? (
                                          <input type="hidden" name="record_id" value={recordId} />
                                        ) : (
                                          <>
                                            <input type="hidden" name="brand_name" value={g.brandName} />
                                            <input type="hidden" name="company_name" value={g.companyName ?? ""} />
                                          </>
                                        )}
                                        <input type="hidden" name="doc_type" value={t} />
                                        <input type="file" name="file" accept="application/pdf" required style={{ fontSize: 12.5 }} />
                                        <button className="btn ghost small" type="submit">
                                          <Upload size={13} /> Unggah
                                        </button>
                                      </ActionForm>
                                    ) : (
                                      <div className="muted small-text" style={{ marginTop: 5 }}>
                                        Belum diunggah
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                            {!recordId && (
                              <p className="muted small-text" style={{ marginTop: 10 }}>
                                Grup ini belum memiliki record administrasi — record akan dibuat otomatis saat dokumen pertama diunggah.
                              </p>
                            )}
                          </>
                        </div>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              </Fragment>
            );
          })}
          {groups.length === 0 && (
            <tr className="m-empty">
              <td colSpan={6} className="muted">Belum ada transaksi branding.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
