"use client";
import DialogLayer from "@/components/DialogLayer";
import {clientFetch} from '@/lib/client-request';

import { useEffect, useMemo, useState } from "react";
import {useFeedbackRouter as useRouter} from "@/lib/feedback-router";
import { ChevronLeft, ChevronRight, Eye, FileDown, LoaderCircle, RefreshCw } from "lucide-react";
import { formatRupiah } from "@/lib/branding";
import type { IncomeClaimItem } from "@/lib/branding-income-claims";

type CompanyGroup = { company: string; items: IncomeClaimItem[] };
type SavedReport = { id: string; title: string; report_month: string; pdf_file_name: string; created_at: string };

function monthLabel(key: string) {
  return new Date(`${key}-01T00:00:00Z`).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function BrandingIncomeClaimBuilder({
  months,
  companies,
  reports,
  defaultReportMonth,
  hasBrandingData,
  dataError,
  schemaError,
  documentsAllowed,
  schemaReady,
}: {
  months: string[];
  companies: CompanyGroup[];
  reports: SavedReport[];
  defaultReportMonth: string;
  hasBrandingData: boolean;
  dataError: string;
  schemaError: string;
  documentsAllowed: boolean;
  schemaReady: boolean;
}) {
  const router = useRouter();
  const [sourceMonths, setSourceMonths] = useState<string[]>(months[0] ? [months[0]] : []);
  const [reportMonth, setReportMonth] = useState(defaultReportMonth);
  const [checkedItems, setCheckedItems] = useState<string[]>([]);
  const [dates,setDates]=useState<Record<string,string>>({});
  const [tablePage, setTablePage] = useState(1);
  const [busy, setBusy] = useState<"preview" | "finalize" | null>(null);
  const [message, setMessage] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewFingerprint, setPreviewFingerprint] = useState("");
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  const groups = companies.map((group) => ({
    ...group,
    items: group.items.filter((item) => sourceMonths.includes(item.revenueMonth)),
  })).filter((group) => group.items.length > 0);
  const allUnclaimedKeys = groups.flatMap((group) => group.items.filter((item) => item.claimed === false).map((item) => item.key));
  const pageCount = Math.max(1, Math.ceil(groups.length / 10));
  const visibleGroups = groups.slice((tablePage - 1) * 10, tablePage * 10);
  useEffect(() => { setTablePage((page) => Math.min(page, pageCount)); }, [pageCount]);
  const selectedItems = useMemo(
    () => groups.flatMap((group) => group.items).filter((item) => checkedItems.includes(item.key) && item.claimed === false),
    [groups, checkedItems],
  );
  const scheduled=selectedItems.filter(i=>i.ordinal);
  const ready=selectedItems.length>0 && scheduled.every(i=>dates[i.key]);
  const selected=JSON.stringify({itemKeys:selectedItems.map(i=>i.key),paymentDates:Object.fromEntries(scheduled.map(i=>[i.key,dates[i.key]]))});
  const [summary,setSummary]=useState({selection:"",total:"0"});
  useEffect(()=>{
    if(!ready)return;
    const controller=new AbortController();
    clientFetch("/api/branding/income/total",{method:"POST",headers:{"content-type":"application/json"},body:selected,signal:controller.signal})
      .then(async r=>{if(!r.ok)throw new Error("Gagal membaca total pilihan.");return r.json();})
      .then(data=>{if(!controller.signal.aborted)setSummary({selection:selected,total:data.total});})
      .catch(e=>{if(!controller.signal.aborted)setMessage(e.message);});
    return ()=>controller.abort();
  },[selected,ready]);
  const total=summary.selection===selected?summary.total:null;

  function toggleSourceMonth(month: string) {
    setSourceMonths((current) => current.includes(month) ? current.filter((item) => item !== month) : [...current, month].sort((a, b) => b.localeCompare(a)));
    setMessage("");
    setPreviewUrl("");
    setPreviewFingerprint("");
    setTablePage(1);
  }

  async function run(action: "preview" | "finalize") {
    if (!ready || !reportMonth) return;
    setBusy(action);
    setMessage("");
    try {
      const response = await clientFetch("/api/branding/income/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reportMonth, ...JSON.parse(selected), previewFingerprint }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { message?: string } | null;
        throw new Error(body?.message ?? "Laporan gagal diproses.");
      }
      const blob = await response.blob();
      if (action === "preview") {
        setPreviewUrl(URL.createObjectURL(blob));
        const missing=Number(response.headers.get("X-FIMO-Missing-Attachments")??0);
        if(missing)setMessage(missing+" lampiran tidak tersedia. Nama berkas ada pada halaman dokumen pendukung. Pulihkan atau unggah ulang di Dokumen Branding, lalu pratinjau kembali.");
        setPreviewFingerprint(response.headers.get("X-FIMO-Preview-Fingerprint") ?? "");
      } else {
        saveBlob(blob, `Laporan-Pendapatan-Branding-${reportMonth}.pdf`);
        setPreviewUrl("");
        setPreviewFingerprint("");
        setCheckedItems([]);
        setMessage("Laporan berhasil disimpan dan branding terpilih ditandai sudah dilaporkan.");
        router.refresh();
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Laporan gagal diproses.");
    } finally {
      setBusy(null);
    }
  }

  function toggleItem(key: string) {
    setCheckedItems((current) => current.includes(key)
      ? current.filter((item) => item !== key)
      : [...current, key]);
    setPreviewUrl("");
    setPreviewFingerprint("");
  }

  return <div className="branding-income-claim">
    <section className="card" style={{ padding: 16 }}>
      <div className="income-claim-toolbar">
        <div className="income-claim-period-picker"><span>Periode data branding</span><div>{months.map((month) => <button type="button" key={month} className={`income-claim-month-chip${sourceMonths.includes(month) ? " selected" : ""}`} aria-pressed={sourceMonths.includes(month)} onClick={() => toggleSourceMonth(month)}>{monthLabel(month)}</button>)}{!months.length && <span className="muted small-text">Belum ada periode tersedia</span>}</div></div>
        <label>Bulan laporan
          <input type="month" value={reportMonth} onChange={(event) => { setReportMonth(event.target.value); setPreviewUrl(""); setPreviewFingerprint(""); }} />
        </label>
        <div className="income-claim-actions">
          <button type="button" className="btn ghost" disabled={!ready || selectedItems.length > 100 || busy !== null || !documentsAllowed || !schemaReady || Boolean(dataError)} onClick={() => void run("preview")}>
            {busy === "preview" ? <LoaderCircle size={16} className="income-claim-spin" /> : <Eye size={16} />} Pratinjau PDF
          </button>
        </div>
      </div>
      {scheduled.map(i=><label key={i.key}>Tanggal uang diterima · {i.referenceNo} · Termin {i.ordinal} (jatuh tempo {i.due})
        <input type="date" value={dates[i.key]??''} onChange={e=>{setDates({...dates,[i.key]:e.target.value});setPreviewUrl("");setPreviewFingerprint("");}}/></label>)}
      <p className="muted small-text" style={{ margin: "10px 0 0" }}>
        Pilih nomor referensi yang mau diklaim. Satu laporan boleh berisi beberapa referensi, dari perusahaan yang sama maupun berbeda. Bulan laporan dipilih terpisah; contoh data Januari dapat dimasukkan ke laporan Maret.
      </p>
      {!documentsAllowed && <p className="income-claim-message error" role="alert">Akun ini belum memiliki izin melihat Dokumen Branding, sehingga pratinjau dan finalisasi berkas gabungan tidak tersedia.</p>}
      {dataError && <p className="income-claim-message error" role="alert">{dataError}</p>}
      {selectedItems.length > 100 && <p className="income-claim-message error" role="alert">Maksimal 100 data per laporan. Kurangi periode atau perusahaan yang dipilih.</p>}
      {!schemaReady && <p className="income-claim-message error" role="alert">Status laporan klaim belum tersedia. Pastikan migration 0030 dan izin akses tabel sudah aktif.{schemaError ? ` Detail: ${schemaError}` : ""}</p>}
      {message && <p className={`income-claim-message${message.startsWith("Laporan berhasil") ? " success" : " error"}`} role="status">{message}</p>}
    </section>

    <section className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div className="income-claim-table-heading">
        <div><h3 style={{ margin: 0 }}>Daftar Branding</h3><p className="muted small-text" style={{ margin: "4px 0 0" }}>{sourceMonths.length ? sourceMonths.map(monthLabel).join(", ") : "Pilih periode data"} · {groups.reduce((sum, group) => sum + group.items.filter((item) => item.claimed === false).length, 0)} belum dilaporkan</p></div>
        <div className="income-claim-table-controls">
          {groups.length > 10 && <div className="income-claim-pager"><button type="button" className="btn ghost small" aria-label="Halaman sebelumnya" disabled={tablePage <= 1} onClick={() => setTablePage((page) => Math.max(1, page - 1))}><ChevronLeft size={14} /></button><span>{tablePage} / {pageCount}</span><button type="button" className="btn ghost small" aria-label="Halaman berikutnya" disabled={tablePage >= pageCount} onClick={() => setTablePage((page) => Math.min(pageCount, page + 1))}><ChevronRight size={14} /></button></div>}
          {allUnclaimedKeys.length > 0 && <button type="button" className="btn ghost small" onClick={() => setCheckedItems(allUnclaimedKeys.every((key) => checkedItems.includes(key)) ? [] : [...new Set([...checkedItems, ...allUnclaimedKeys])])}>
            {allUnclaimedKeys.every((key) => checkedItems.includes(key)) ? "Batal pilih semua" : "Pilih semua"}
          </button>}
        </div>
      </div>
      <div className="table-wrap">
        <table className="mtable">
        <thead><tr><th style={{ width: 52 }}>Pilih</th><th>Perusahaan / Branding</th><th>Periode data</th><th>Status branding</th><th>Status klaim</th><th>Referensi</th><th>Armada</th><th className="right">Nominal</th></tr></thead>
          <tbody>
            {visibleGroups.map((group) => <CompanyRows key={group.company} group={group} checkedItems={checkedItems} onToggleItem={toggleItem} />)}
            {!groups.length && <tr><td colSpan={8} className="muted" style={{ textAlign: "center", padding: 30 }}>{!sourceMonths.length ? "Pilih satu atau beberapa periode data untuk melihat branding." : hasBrandingData ? "Tidak ada data pada periode terpilih." : "Belum ada data branding bernilai untuk dilaporkan."}</td></tr>}
          </tbody>
          {selectedItems.length > 0 && <tfoot><tr><th colSpan={7} style={{ textAlign: "right" }}>Total terpilih termasuk denda</th><th className="right">{formatRupiah(total)}</th></tr></tfoot>}
        </table>
      </div>
    </section>

    <section className="card" style={{ padding: 16 }}>
      <div className="income-claim-table-heading" style={{ padding: 0, border: 0 }}>
        <div><h3 style={{ margin: 0 }}>Laporan tersimpan</h3><p className="muted small-text" style={{ margin: "4px 0 0" }}>Snapshot laporan final beserta PDF gabungan yang sudah disetujui.</p></div>
        <button type="button" className="btn ghost small" onClick={() => router.refresh()}><RefreshCw size={14} /> Muat ulang</button>
      </div>
      <div className="table-wrap" style={{ marginTop: 12 }}><table className="mtable">
        <thead><tr><th>Bulan laporan</th><th>Nama laporan</th><th>Tanggal dibuat</th><th /></tr></thead>
        <tbody>{reports.map((report) => <tr key={report.id}>
          <td>{monthLabel(String(report.report_month).slice(0, 7))}</td><td>{report.title}</td>
          <td>{new Date(report.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB</td>
          <td>{documentsAllowed ? <a className="btn ghost small" href={`/api/branding/income/reports/${encodeURIComponent(report.id)}`}><FileDown size={14} /> Unduh PDF</a> : <span className="muted small-text">Izin dokumen diperlukan</span>}</td>
        </tr>)}
        {!reports.length && <tr><td colSpan={4} className="muted" style={{ textAlign: "center", padding: 20 }}>Belum ada laporan yang disimpan.</td></tr>}</tbody>
      </table></div>
    </section>

    {previewUrl && <DialogLayer className="income-claim-preview" label="Pratinjau laporan pendapatan branding" dismiss={() => { if (!busy) setPreviewUrl(""); }}>
      <div className="income-claim-preview-panel">
        <div className="income-claim-preview-head"><strong>Pratinjau · Laporan Pendapatan Branding Bulan {monthLabel(reportMonth)}</strong><button type="button" className="btn ghost small" onClick={() => setPreviewUrl("")}>Tutup</button></div>
        <iframe title="Pratinjau PDF laporan pendapatan branding" src={previewUrl} />
        <div className="income-claim-preview-foot"><span className="muted small-text">{message || "Periksa isi laporan dan lampiran sebelum menyimpan."}</span><button type="button" className="btn primary" disabled={busy !== null || !previewFingerprint} onClick={() => void run("finalize")}>{busy === "finalize" ? "Menyimpan…" : "Setujui, simpan & unduh"}</button></div>
      </div>
    </DialogLayer>}
  </div>;
}

function CompanyRows({ group, checkedItems, onToggleItem }: { group: CompanyGroup; checkedItems: string[]; onToggleItem: (key: string) => void }) {
  return <>
    {group.items.map((item) => <tr key={item.key}>
      <td><input type="checkbox" aria-label={`Pilih ${item.brandName}${item.referenceNo ? ` (${item.referenceNo})` : ""}`} checked={checkedItems.includes(item.key)} disabled={item.claimed !== false} onChange={() => onToggleItem(item.key)} /></td>
      <td><strong>{item.brandName}</strong><div className="muted small-text">{group.company || "Perusahaan tidak tercatat"}</div></td>
      <td>{monthLabel(item.revenueMonth)}</td><td>{item.status}</td><td><span className={`income-claim-status${item.claimed === true ? " done" : item.claimed === false ? " pending" : " unknown"}`}>{item.claimed === true ? "Sudah dilaporkan" : item.claimed === false ? "Belum dilaporkan" : "Status belum tersedia"}</span></td><td>{item.referenceNo || "—"}{item.ordinal&&<div>Termin {item.ordinal} · {item.due}</div>}</td><td>{item.buses} bus</td><td className="right">{formatRupiah(item.amount)}</td>
    </tr>)}
  </>;
}
