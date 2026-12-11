"use client";
import {clientFetch} from '@/lib/client-request';
import { useCallback, useEffect, useMemo, useState } from "react";
import { PENALTY_DOC_STATUSES, formatDurationMin, type SpmFinding, type SpmRate } from "@/lib/spm";
import { OPERATORS } from "./spm-data";
import { SpmPager } from "./SpmPager";
import { SpmStatusBadge } from "@/components/datatable/StatusBadge";

type ImportSource = "DISHUB" | "OPERATOR";
type ImportRecord = { sourceRef: string; date: string; time: string; fleet: string; code: string; evidence: string; stopAt: string; resumeAt: string; durationMinutes: number | null };
type Dataset = { name: string; source: ImportSource; operatorName: string; imported: string; rows: string[][]; rawText: string; errors: string[]; duplicates: number; records: ImportRecord[] };
type Batch = { id: string; source: string; operator_name: string | null; file_name: string; row_count: number; inserted_count: number; duplicate_count: number; error_count: number; created_at: string };
type Penalty = { id: string; findingId: string; code: string; amount: string; basis: string; operator: string; docStatus: string; date: string; fleet: string; sourceRef: string };
type GenericDataset = { name: string; source: string; imported: string; rows: string[][]; rawText: string; errors: string[]; duplicates: number };

function parseCsv(text: string) {
  const out: string[][] = []; let row: string[] = [], cell = "", quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '"' && quoted && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = !quoted; else if (c === "," && !quoted) { row.push(cell); cell = ""; } else if ((c === "\n" || c === "\r") && !quoted) { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); if (row.some((x) => x.trim())) out.push(row); row = []; cell = ""; } else cell += c; }
  if (cell || row.length) { row.push(cell); out.push(row); } return out;
}
const idr=(n:string|number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n as number);
const CSV_HEADERS = ["No", "Tanggal", "Waktu Bus Rusak", "Bus", "Jalur", "Kerusakan/Kendala", "Keterangan", "Waktu Bus Pengganti Masuk Jalur", "Waktu Bus Reguler Rusak Masuk Jalur", "Jeda Waktu Bus Reguler Rusak Diganti Bus Pengganti", "Durasi Waktu Perbaikan"];
const MAP_TARGETS = ["Tanggal kejadian", "Nomor lambung", "Waktu kejadian", "Jenis pelanggaran", "Nomor referensi", "Bukti / keterangan", "Jam berhenti", "Jam jalan"] as const;

function extractDate(cell: string): string {
  const m = cell.match(/\d{4}-\d{2}-\d{2}/);
  if (m) return m[0];
  const dmy = cell.match(/(\d{2})[/-](\d{2})[/-](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return "";
}
function extractTime(cell: string): string {
  const m = cell.match(/\d{2}:\d{2}/);
  return m ? m[0] : "";
}

function downloadExampleCsv(source: ImportSource) {
  const sample = ["1", "08/11/2026", "09:49", "J122", "12", "Kelistrikan Dinamo", "Bus Rusak Diperbaiki", "Tidak Diganti", "19:58", "Tidak Diganti", "10:41"];
  const csv = [CSV_HEADERS, sample].map((row) => row.map((value) => `"${value.replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = source === "DISHUB" ? "format-rekonsiliasi-dishub-op006.csv" : "format-rekonsiliasi-operator-op006.csv"; link.click(); URL.revokeObjectURL(url);
}

function parseRepairDuration(value: string): number | null {
  const match = /^\s*(\d{1,3})[:.](\d{2})\s*$/.exec(value);
  if (!match || Number(match[2]) > 59) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function durationClock(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return "—";
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

async function fetchJson(url: string, init?: RequestInit) {
  const r = await clientFetch(url, init);
  return r.json();
}

export function ReconciliationPrototype({canManage}:{canManage:boolean}) {
  const [findings, setFindings] = useState<SpmFinding[]>([]);
  const [fq, setFq] = useState("");
  const [fMonth, setFMonth] = useState("");
  // Pagination server-side (Gelombang 3): daftar perbandingan tidak lagi
  // memuat 846 temuan ke browser — API /api/spm/findings mode paginasi.
  const [fPage, setFPage] = useState(1);
  const [fPer, setFPer] = useState(25);
  const [fSort, setFSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const toggleFSort = (key: string) => {
    setFSort((prev) => (prev?.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
    setFPage(1);
  };
  const fSortMark = (key: string) => (fSort?.key === key ? (fSort.dir === "asc" ? " ↑" : " ↓") : "");
  const [fTotal, setFTotal] = useState(0);
  const [monthCounts, setMonthCounts] = useState<Record<string, number>>({});
  const months = useMemo(() => Object.entries(monthCounts).sort((a, b) => b[0].localeCompare(a[0])), [monthCounts]);
  const totalAll = useMemo(() => Object.values(monthCounts).reduce((a, b) => a + b, 0), [monthCounts]);
  const visibleFindings = findings;
  const [rates, setRates] = useState<SpmRate[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [batchSize, setBatchSize] = useState("10");
  const [batchPage, setBatchPage] = useState(0);
  const [explanations, setExplanations] = useState<Record<string, string>>({});
  // Pola anti-gagal (Irisan 5, Codex #1): keputusan optimistis WAJIB
  // bisa kembali — status tampil dikunci "Menyimpan…" selama PATCH,
  // bila server menolak, tampilan kembali ke status lama + alasan tampil.
  const [buses,setBuses]=useState<{id:string;no_polisi:string;hull_no:string|null;operator:string|null}[]>([]);
  useEffect(()=>{if(canManage)fetchJson('/api/spm/mapping-buses').then(data=>{if(Array.isArray(data))setBuses(data)});},[canManage]);
  const [decideBusy, setDecideBusy] = useState<Record<string, boolean>>({});
  const [decideError, setDecideError] = useState<Record<string, string>>({});
  const [explainBusy, setExplainBusy] = useState<Record<string, boolean>>({});
  const [explainError, setExplainError] = useState<Record<string, string>>({});
  const [operator, setOperator] = useState<string>(OPERATORS[0]);
  const [datasets, setDatasets] = useState<Record<ImportSource, Dataset | null>>({ DISHUB: null, OPERATOR: null });
  const [uploadMessage, setUploadMessage] = useState<Record<ImportSource, string>>({ DISHUB: "", OPERATOR: "" });
  const [sourceSaved, setSourceSaved] = useState<Record<ImportSource, boolean>>({ DISHUB: false, OPERATOR: false });
  const [continueMessage, setContinueMessage] = useState("");
  const [summary, setSummary] = useState<{ month: string; operator: string; code: string; count: number; total: string }[]>([]);
  const [summaryMonth, setSummaryMonth] = useState("");
  const [showExtraCategory, setShowExtraCategory] = useState(false);
  const [extraCode, setExtraCode] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  // Import generik tree tetap tersedia untuk seluruh kode pelanggaran.
  const [genericSource, setGenericSource] = useState<"Dishub" | "Operator">("Dishub");
  const [genericDataset, setGenericDataset] = useState<GenericDataset | null>(null);
  const [genericMap, setGenericMap] = useState<Record<string, string>>({});
  const [genericMessage, setGenericMessage] = useState("");

  const refreshMeta = useCallback(async () => {
    const [r, b] = await Promise.all([fetchJson("/api/spm/rates"), fetchJson("/api/spm/batches")]);
    setRates(r.rates ?? []);
    setBatches(b.batches ?? []);
  }, []);
  const loadPage = useCallback(async () => {
    const qs = new URLSearchParams({ page: String(fPage), per: String(fPer) });
    if (fMonth) qs.set("month", fMonth);
    if (fq.trim()) qs.set("q", fq.trim());
    if (fSort) { qs.set("sort", fSort.key); qs.set("dir", fSort.dir); }
    const f = await fetchJson(`/api/spm/findings?${qs}`);
    const pageRows = (f.findings ?? []) as SpmFinding[];
    setFindings(pageRows);
    setFTotal(f.total ?? pageRows.length);
    if (f.monthCounts) setMonthCounts(f.monthCounts);
    setExplanations((prev) => ({ ...Object.fromEntries(pageRows.map((x) => [x.id, x.explanation])), ...prev }));
  }, [fPage, fPer, fMonth, fq, fSort]);
  const refresh = useCallback(async () => { await Promise.all([refreshMeta(), loadPage()]); }, [refreshMeta, loadPage]);
  const refreshSummary = useCallback(async () => {
    const res = await fetchJson("/api/spm/reconciliation/summary");
    if (Array.isArray(res.summary)) setSummary(res.summary);
  }, []);
  useEffect(() => { refreshMeta().catch(() => {}); }, [refreshMeta]);
  useEffect(() => { refreshSummary().catch(() => {}); }, [refreshSummary]);
  useEffect(() => {
    const t = setTimeout(() => { loadPage().catch(() => {}); }, 250);
    return () => clearTimeout(t);
  }, [loadPage]);

  const rateFor = (code: string) => rates.find((x) => x.kode_pelanggaran === code);

  async function loadGeneric(file?: File) {
    if (!file) return;
    const rawText = await file.text(); const rows = parseCsv(rawText);
    if (rows.length < 2) { setGenericMessage("CSV kosong atau hanya berisi header."); return; }
    const headers = rows[0]; const errors: string[] = [];
    if (headers.some((h) => !h.trim())) errors.push("Header memiliki nama kolom kosong.");
    if (new Set(headers.map((h) => h.trim().toLowerCase())).size !== headers.length) errors.push("Header memiliki nama kolom duplikat.");
    rows.slice(1).forEach((r, i) => { if (r.length !== headers.length) errors.push(`Baris ${i + 2}: jumlah kolom berbeda dari header.`); });
    const keys = rows.slice(1).map((r) => r.join("|").toLowerCase()); const duplicates = keys.length - new Set(keys).size;
    setGenericDataset({ name: file.name, source: genericSource === "Dishub" ? "Dishub Monitoring" : `Rekonsiliasi ${operator}`, imported: new Date().toLocaleString("id-ID"), rows, rawText, errors, duplicates });
    const guess: Record<string, string> = {};
    for (const h of headers) {
      const low = h.trim().toLowerCase();
      if (/tanggal|date/.test(low)) guess[h] = "Tanggal kejadian";
      else if (/berhenti|stop/.test(low)) guess[h] = "Jam berhenti";
      else if (/jalan|resume|lanjut/.test(low)) guess[h] = "Jam jalan";
      else if (/lambung|armada|fleet|bus/.test(low)) guess[h] = "Nomor lambung";
      else if (/waktu|jam|time/.test(low)) guess[h] = "Waktu kejadian";
      else if (/pelanggaran|kode|code|jenis/.test(low)) guess[h] = "Jenis pelanggaran";
      else if (/id_laporan|referensi|ref|nomor_rekonsiliasi/.test(low)) guess[h] = "Nomor referensi";
      else if (/uraian|bukti|keterangan|hasil/.test(low)) guess[h] = "Bukti / keterangan";
      else guess[h] = "";
    }
    setGenericMap(guess);
    setGenericMessage(`${rows.length - 1} baris dibaca · ${errors.length} masalah struktur · ${duplicates} baris duplikat identik. Atur pemetaan kolom sebelum menyimpan.`);
  }

  async function saveGeneric() {
    if (!genericDataset) return;
    const headers = genericDataset.rows[0];
    const colFor = (target: string) => headers.findIndex((h) => genericMap[h] === target);
    const iDate = colFor("Tanggal kejadian"), iFleet = colFor("Nomor lambung"), iTime = colFor("Waktu kejadian"), iCode = colFor("Jenis pelanggaran"), iRef = colFor("Nomor referensi"), iEvidence = colFor("Bukti / keterangan"), iStop = colFor("Jam berhenti"), iResume = colFor("Jam jalan");
    if (iDate < 0 || iFleet < 0 || iCode < 0) { setGenericMessage("Pemetaan wajib: Tanggal kejadian, Nomor lambung, dan Jenis pelanggaran."); return; }
    const rows = genericDataset.rows.slice(1).map((r) => ({ sourceRef: iRef >= 0 ? r[iRef]?.trim() : "", date: extractDate(r[iDate] ?? ""), time: iTime >= 0 ? extractTime(r[iTime] ?? "") : extractTime(r[iDate] ?? ""), fleet: r[iFleet]?.trim(), code: r[iCode]?.trim(), evidence: iEvidence >= 0 ? r[iEvidence]?.trim() : "", stopAt: iStop >= 0 ? extractTime(r[iStop] ?? "") : "", resumeAt: iResume >= 0 ? extractTime(r[iResume] ?? "") : "" }));
    setSaving(true);
    try {
      const res = await fetchJson("/api/spm/findings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: genericSource === "Dishub" ? "DISHUB" : "OPERATOR", operatorName: operator, fileName: genericDataset.name, rawCsv: genericDataset.rawText, rows }) });
      if (res.error) { setGenericMessage(`Gagal menyimpan: ${res.error}.`); return; }
      setGenericMessage(genericSource === "Dishub" ? `Tersimpan: ${res.inserted} temuan · ${res.duplicates} duplikat · ${res.errors} masalah.` : `Rekonsiliasi tersimpan: ${res.matched} cocok · ${res.clarified ?? 0} klarifikasi diajukan (< 03:00) · ${res.unmatched} tidak cocok · ${res.errors} masalah.`);
      setGenericDataset(null); await Promise.all([refresh(), refreshSummary()]);
    } finally { setSaving(false); }
  }

  async function load(source: ImportSource, file?: File) {
    if (!file) return;
    const rawText = await file.text(); const rows = parseCsv(rawText);
    if (rows.length < 2) { setUploadMessage((m) => ({ ...m, [source]: "CSV kosong atau hanya berisi header." })); return; }
    const headers = rows[0].map((h) => h.replace(/^\uFEFF/, "").replace(/\s+/g, " ").trim()); const errors: string[] = [];
    if (headers.some((h) => !h)) errors.push("Header memiliki nama kolom kosong.");
    if (new Set(headers.map((h) => h.toLowerCase())).size !== headers.length) errors.push("Header memiliki nama kolom duplikat.");
    if (headers.length !== CSV_HEADERS.length || headers.some((h, i) => h.toLowerCase() !== CSV_HEADERS[i].toLowerCase())) errors.push("Header tidak sesuai format CSV Rekonsiliasi OP-006. Unduh format resmi lalu sesuaikan kolomnya.");
    rows.slice(1).forEach((r, i) => { if (r.length !== headers.length) errors.push(`Baris ${i + 2}: jumlah kolom berbeda dari header.`); });
    const col = (name: string) => CSV_HEADERS.indexOf(name);
    const records: ImportRecord[] = rows.slice(1).map((r, i) => {
      const date = extractDate(r[col("Tanggal")] ?? "");
      const fleet = (r[col("Bus")] ?? "").trim().toUpperCase();
      const time = extractTime(r[col("Waktu Bus Rusak")] ?? "");
      const durationMinutes = parseRepairDuration(r[col("Durasi Waktu Perbaikan")] ?? "");
      if (!date) errors.push(`Baris ${i + 2}: tanggal tidak valid.`);
      if (!time) errors.push(`Baris ${i + 2}: waktu bus rusak wajib berformat HH:mm.`);
      if (!fleet) errors.push(`Baris ${i + 2}: nomor lambung kosong.`);
      if (durationMinutes === null && r[col("Durasi Waktu Perbaikan")]?.trim()) errors.push(`Baris ${i + 2}: durasi wajib berformat HH:mm, contoh 02:22.`);

      const evidence = [
        `Jalur ${r[col("Jalur")] ?? "-"}`,
        `Kerusakan/kendala: ${r[col("Kerusakan/Kendala")] ?? "-"}`,
        `Keterangan: ${r[col("Keterangan")] ?? "-"}`,
        `Bus pengganti masuk: ${r[col("Waktu Bus Pengganti Masuk Jalur")] ?? "-"}`,
        `Bus reguler kembali: ${r[col("Waktu Bus Reguler Rusak Masuk Jalur")] ?? "-"}`,
        `Jeda penggantian: ${r[col("Jeda Waktu Bus Reguler Rusak Diganti Bus Pengganti")] ?? "-"}`,
      ].join(" · ");
      return {
        sourceRef: `${date}-${fleet}-${(r[col("No")] ?? String(i + 1)).trim()}`,
        date, time, fleet, code: "OP-006", evidence,
        stopAt: extractTime(r[col("Waktu Bus Rusak")] ?? ""),
        resumeAt: extractTime(r[col("Waktu Bus Reguler Rusak Masuk Jalur")] ?? ""), durationMinutes,
      };
    });
    const keys = records.map((r) => `${r.date}|${r.time}|${r.fleet}|${r.code}`.toLowerCase());
    const duplicates = keys.length - new Set(keys).size;
    if (duplicates) errors.push(`${duplicates} data dengan tanggal, waktu, lambung, dan kode yang sama terdeteksi.`);
    const dataset: Dataset = { name: file.name, source, operatorName: source === "OPERATOR" ? operator : "", imported: new Date().toLocaleString("id-ID"), rows, rawText, errors, duplicates, records };
    setDatasets((all) => ({ ...all, [source]: dataset }));
    setSourceSaved((saved) => ({ ...saved, [source]: false }));
    setContinueMessage("");
    const identified = records.filter((r) => r.date && r.fleet && r.durationMinutes !== null).length;
    setUploadMessage((m) => ({ ...m, [source]: `${file.name} · ${identified}/${records.length} pelanggaran teridentifikasi · ${errors.length ? `${errors.length} masalah format` : "format sesuai"}.` }));
  }

  async function saveToDb(source: ImportSource) {
    const dataset = datasets[source];
    if (!dataset) return;
    if (dataset.errors.length) { setUploadMessage((m) => ({ ...m, [source]: "Simpan diblokir. Perbaiki format CSV terlebih dahulu." })); return; }
    setSaving(true);
    try {
      const res = await fetchJson("/api/spm/findings", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, operatorName: dataset.operatorName, fileName: dataset.name, rawCsv: dataset.rawText, rows: dataset.records }),
      });
      if (res.error) { setUploadMessage((m) => ({ ...m, [source]: `Gagal menyimpan: ${res.error}. Pastikan akun Anda punya akses tulis SPM.` })); return; }
      setUploadMessage((m) => ({ ...m, [source]: source === "DISHUB"
        ? `Tersimpan: ${res.inserted} temuan baru · ${res.duplicates} duplikat ditolak · ${res.errors} baris bermasalah.`
        : `Rekonsiliasi tersimpan: ${res.matched} data cocok · ${res.clarified ?? 0} Klarifikasi Diajukan (gugur dari penetapan, < 03:00) · ${res.stillViolation ?? 0} tetap terindikasi · ${res.unmatched} tidak ditemukan pasangannya · ${res.errors} bermasalah.` }));
      setDatasets((all) => ({ ...all, [source]: null }));
      setSourceSaved((saved) => ({ ...saved, [source]: true }));
      await Promise.all([refresh(), refreshSummary()]);
    } finally { setSaving(false); }
  }

  async function continueToReconciliation() {
    setSaving(true);
    try {
      await Promise.all([refresh(), refreshSummary()]);
      setContinueMessage("Rekonsiliasi sudah disimpan. Tinjau perbandingan dan rekap pelanggaran di bawah.");
      document.getElementById("spm-reconciliation-results")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } finally { setSaving(false); }
  }

  async function downloadClarificationReport(month: string) {
    setReportBusy(true);
    try {
      const response = await clientFetch(`/api/spm/reconciliation/report?month=${encodeURIComponent(month)}`);
      if (!response.ok) { setContinueMessage("Laporan belum dapat dibuat. Pastikan data rekonsiliasi periode ini sudah disimpan."); return; }
      const blob = await response.blob(); const url = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = url; link.download = `Surat-Klarifikasi-SPM-${month}.pdf`; link.click(); URL.revokeObjectURL(url);
    } finally { setReportBusy(false); }
  }
  /** Keputusan manusia: hanya 2 tombol — Disetujui / Disanggah (bukan dropdown).
      Alasan penolakan ditulis di kolom penjelasan; ikut terkirim saat Disanggah.
      Pola anti-gagal (Irisan 5): tampil "Menyimpan…" selama PATCH; bila
      server menolak (izin/tidak valid/gangguan), status tampil KEMBALI ke
      semula + alasan ditampilkan — jangan pernah membiarkan tampilan
      berbeda dari status tersimpan. */
  async function decide(id: string, status: "Disetujui" | "Disanggah") {
    const prev = findings.find((x) => x.id === id)?.status;
    if (!prev || decideBusy[id]) return;
    setDecideError((e) => ({ ...e, [id]: "" }));
    setDecideBusy((b) => ({ ...b, [id]: true }));
    setFindings((a) => a.map((x) => (x.id === id ? { ...x, status } : x)));
    try {
      const res = await fetchJson(`/api/spm/findings/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status, explanation: explanations[id] ?? "" }) });
      if (res?.error) throw new Error(typeof res.error === "string" ? res.error : "Gagal menyimpan keputusan.");
      await Promise.all([loadPage(),refreshSummary()]);
    } catch (err) {
      setFindings((a) => a.map((x) => (x.id === id ? { ...x, status: prev } : x)));
      setDecideError((e) => ({ ...e, [id]: err instanceof Error ? err.message : "Gagal menyimpan keputusan." }));
    } finally {
      setDecideBusy((b) => ({ ...b, [id]: false }));
    }
  }
  async function saveExplanation(id: string) {
    if (explainBusy[id]) return;
    setExplainError((e) => ({ ...e, [id]: "" }));
    setExplainBusy((b) => ({ ...b, [id]: true }));
    try {
      const res = await fetchJson(`/api/spm/findings/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ explanation: explanations[id] ?? "" }) });
      if (res?.error) throw new Error(typeof res.error === "string" ? res.error : "Gagal menyimpan penjelasan.");
    } catch (err) {
      setExplainError((e) => ({ ...e, [id]: err instanceof Error ? err.message : "Gagal menyimpan penjelasan." }));
    } finally {
      setExplainBusy((b) => ({ ...b, [id]: false }));
    }
  }

  // Paginasi riwayat berkas: opsi tampil 5/10/25/100/Semua + nomor urut global.
  const batchPageSize = batchSize === "all" ? Math.max(batches.length, 1) : Number(batchSize);
  const batchPageCount = Math.max(1, Math.ceil(batches.length / batchPageSize));
  const safeBatchPage = Math.min(batchPage, batchPageCount - 1);
  const visibleBatches = batches.slice(safeBatchPage * batchPageSize, safeBatchPage * batchPageSize + batchPageSize);
  const uploadSources: { source: ImportSource; title: string; label: string }[] = [
    { source: "DISHUB", title: "Regulator", label: "Dishub" },
    { source: "OPERATOR", title: "Operator", label: operator },
  ];
  const summaryMonths = [...new Set([...Object.keys(monthCounts),...summary.map((row) => row.month)])].sort((a, b) => b.localeCompare(a));
  const activeSummaryMonth = summaryMonths.includes(summaryMonth) ? summaryMonth : summaryMonths[0] ?? "";
  const visibleSummary = summary.filter((row) => row.month === activeSummaryMonth);

  return <>
    <h1 className="section-title">Rekonsiliasi</h1>
    <p className="subtitle">Perbandingan monitoring Dishub dan laporan operator — tersimpan di database.</p>
    <section className="card spm-panel"><h2>Impor generik untuk semua kode pelanggaran</h2>
      <p className="muted small-text">Pilih sumber, unggah CSV, lalu petakan kolom. Alur ini mendukung kode pelanggaran apa pun yang tersedia pada data dan master tarif.</p>
      <div className="spm-filters"><label>Sumber<select value={genericSource} onChange={(e) => setGenericSource(e.target.value as "Dishub" | "Operator")}><option>Dishub</option><option>Operator</option></select></label>{genericSource === "Operator" && <label>Operator<select value={operator} onChange={(e) => setOperator(e.target.value)}>{OPERATORS.map((name) => <option key={name}>{name}</option>)}</select></label>}<label>CSV<input type="file" disabled={!canManage} accept=".csv,text/csv" onChange={(e) => { void loadGeneric(e.target.files?.[0]); e.currentTarget.value = ""; }} /></label></div>
      {genericMessage && <p role="status">{genericMessage}</p>}
      {genericDataset && <><p><b>{genericDataset.source}</b> · {genericDataset.name} · {genericDataset.imported} · {genericDataset.rows.length - 1} baris</p><p>Petakan kolom sesuai isi CSV:</p><div className="spm-mapping">{Object.keys(genericMap).map((header) => <label key={header}>{header}<select value={genericMap[header]} onChange={(e) => setGenericMap((current) => ({ ...current, [header]: e.target.value }))}><option value="">Tidak dipetakan</option>{MAP_TARGETS.map((target) => <option key={target}>{target}</option>)}</select></label>)}</div>{genericDataset.errors.length > 0 && <div className="spm-banner warn">{genericDataset.errors.slice(0, 5).join(" ")}</div>}{genericDataset.duplicates > 0 && <div className="spm-banner warn">Ditemukan {genericDataset.duplicates} baris duplikat identik; database akan menolak duplikat saat disimpan.</div>}<div className="table-wrap"><table className="mtable"><tbody>{genericDataset.rows.slice(0, 9).map((row, i) => <tr key={i}>{row.map((value, j) => i === 0 ? <th key={j}>{value}</th> : <td key={j}>{value}</td>)}</tr>)}</tbody></table></div><p><button type="button" className="btn primary" disabled={!canManage || saving || genericDataset.errors.length > 0} onClick={() => void saveGeneric()}>{saving ? "Menyimpan…" : genericSource === "Dishub" ? "Simpan temuan ke database" : "Simpan rekonsiliasi operator"}</button></p></>}
    </section>
<section className="card spm-panel">
      <h2>Format CSV sumber</h2>
      <p className="muted small-text">Gunakan susunan kolom yang sama untuk regulator dan operator. Format ini digunakan untuk rekonsiliasi OP-006.</p>
      <div className="spm-filters">
        <button type="button" className="btn ghost" onClick={() => downloadExampleCsv("DISHUB")}>Unduh format CSV regulator (Dishub)</button>
        <button type="button" className="btn ghost" onClick={() => downloadExampleCsv("OPERATOR")}>Unduh format CSV operator (PT AMI)</button>
      </div>
    </section>
    <section className="card spm-panel">
      <h2>Import data sumber</h2>
      <article className="spm-import-category">
        <div className="spm-import-heading">
          <div><h3>Data pelanggaran bus gagal operasional</h3><p>Kode OP-006 · Bus gagal beroperasi saat melayani trayek karena gangguan teknis/mekanis</p></div>
          <span className="tag">Batas evaluasi 03:00</span>
        </div>
        <div className="spm-upload-grid">
          {uploadSources.map(({ source, title, label }) => {
            const dataset = datasets[source];
            const identified = dataset?.records.filter((row) => row.date && row.fleet && row.durationMinutes !== null).length ?? 0;
            const violations = dataset?.records.filter((row) => row.durationMinutes !== null && row.durationMinutes >= 180).length ?? 0;
            const noViolations = dataset?.records.filter((row) => (row.durationMinutes ?? -1) < 180).length ?? 0;
            return <section className="spm-source-upload" key={source}>
              <div className="spm-source-head"><b>{title} · {label}</b><span className={sourceSaved[source] ? "tag on" : "tag"}>{sourceSaved[source] ? "Tersimpan" : dataset ? (dataset.errors.length ? "Format perlu diperiksa" : "Siap diperiksa") : "Belum diunggah"}</span></div>
              {source === "OPERATOR" && <label>Nama operator<select value={operator} onChange={(e) => { const value = e.target.value; setOperator(value); setDatasets((all) => ({ ...all, OPERATOR: all.OPERATOR ? { ...all.OPERATOR, operatorName: value } : null })); }}>{OPERATORS.map((name) => <option key={name}>{name}</option>)}</select></label>}
              <label>Unggah CSV<input type="file" disabled={!canManage} accept=".csv,text/csv" onChange={(e) => { void load(source, e.target.files?.[0]); e.currentTarget.value = ""; }} /></label>
              <p className="small-text muted" role="status">{uploadMessage[source] || "Belum ada file yang diunggah."}</p>
              {dataset && <>
                <p className="small-text"><b>Kesesuaian format:</b> {dataset.errors.length ? "Tidak sesuai" : "Sesuai"} · <b>Teridentifikasi:</b> {identified}/{dataset.records.length} · <b>Indikasi ≥ 03:00:</b> {violations} · <b>&lt; 03:00:</b> {noViolations}</p>
                {dataset.errors.length > 0 && <div className="spm-banner warn">{dataset.errors.slice(0, 4).map((error) => <div key={error}>{error}</div>)}</div>}
                <div className="table-wrap"><table className="mtable"><tbody>{dataset.rows.slice(0, 4).map((row, i) => <tr key={i}>{row.map((value, j) => i === 0 ? <th key={j}>{value}</th> : <td key={j}>{value}</td>)}</tr>)}</tbody></table></div>
                {dataset.rows.length > 4 && <p className="small-text muted">Pratinjau {dataset.rows.length - 1} baris tersedia.</p>}
              </>}
              <button type="button" className="btn primary" disabled={!dataset || Boolean(dataset.errors.length) || saving} onClick={() => void saveToDb(source)}>{saving ? "Menyimpan…" : "Simpan"}</button>
            </section>;
          })}
        </div>
        <p className="small-text muted">Durasi diambil dari kolom “Durasi Waktu Perbaikan”. Durasi operator kosong atau di bawah 03:00 berstatus Klarifikasi Diajukan (gugur dari penetapan); tepat 03:00 atau lebih tetap diperiksa.</p>
      </article>
      <div className="spm-add-category">
        <button type="button" className="btn ghost" onClick={() => setShowExtraCategory((visible) => !visible)}>+ Tambah data pelanggaran lain</button>
        {showExtraCategory && <div className="spm-source-upload">
          <label>Jenis dan kode pelanggaran<select value={extraCode} onChange={(e) => setExtraCode(e.target.value)}><option value="">Pilih kode pelanggaran</option>{rates.filter((rate) => rate.kode_pelanggaran !== "OP-006").map((rate) => <option key={rate.kode_pelanggaran} value={rate.kode_pelanggaran}>{rate.kode_pelanggaran} · {rate.deskripsi_pelanggaran}</option>)}</select></label>
          <p className="small-text muted">{extraCode ? "Kategori tercatat untuk rancangan berikutnya. Import dan rekonsiliasi untuk kode ini belum diaktifkan sebelum format data sumbernya disepakati." : "Pilih kategori sesuai daftar kode pelanggaran. Alur impor kategori lain akan mengikuti format sumber yang ditetapkan."}</p>
        </div>}
      </div>
      {fTotal > 0 && <div className="spm-continue">
        <button type="button" className="btn primary" disabled={!canManage || saving} onClick={() => void continueToReconciliation()}>{saving ? "Memuat…" : "Simpan rekon dan lanjutkan"}</button>
        {continueMessage && <span role="status">{continueMessage}</span>}
      </div>}
    </section>
    <section className="card spm-panel"><h2>Riwayat berkas tersimpan</h2>
      <div className="spm-filters"><label>Tampilkan<select value={batchSize} onChange={(e) => { setBatchSize(e.target.value); setBatchPage(0); }}><option value="5">5</option><option value="10">10</option><option value="25">25</option><option value="100">100</option><option value="all">Semua</option></select></label><span className="muted">Menampilkan {visibleBatches.length ? safeBatchPage * batchPageSize + 1 : 0}–{safeBatchPage * batchPageSize + visibleBatches.length} dari {batches.length} berkas</span>{batchPageCount > 1 && <><button type="button" className="btn ghost" disabled={safeBatchPage === 0} onClick={() => setBatchPage(safeBatchPage - 1)}>‹ Sebelumnya</button><span className="muted">Halaman {safeBatchPage + 1} dari {batchPageCount}</span><button type="button" className="btn ghost" disabled={safeBatchPage >= batchPageCount - 1} onClick={() => setBatchPage(safeBatchPage + 1)}>Berikutnya ›</button></>}</div>
      <div className="table-wrap"><table className="mtable dt-table"><thead><tr><th>No</th><th>Sumber</th><th>Nama file</th><th>Waktu impor</th><th>Baris sumber</th><th>Masuk</th><th>Duplikat</th><th>Masalah</th></tr></thead><tbody>{visibleBatches.map((b, i) => <tr key={b.id}><td>{safeBatchPage * batchPageSize + i + 1}</td><td>{b.source === "DISHUB" ? "Dishub Monitoring" : `Rekonsiliasi ${b.operator_name ?? "Operator"}`}</td><td>{b.file_name}</td><td>{new Date(b.created_at).toLocaleString("id-ID")}</td><td>{b.row_count}</td><td>{b.inserted_count}</td><td>{b.duplicate_count}</td><td>{b.error_count}</td></tr>)}{!batches.length && <tr><td colSpan={8}>Belum ada berkas tersimpan.</td></tr>}</tbody></table></div></section>
<section id="spm-reconciliation-results" className="card spm-panel">
      <h2>Rekonsiliasi pelanggaran bus gagal operasional · OP-006</h2>
      <div className="spm-filters"><label>Bulan<select value={fMonth} onChange={(e) => { setFMonth(e.target.value); setFPage(1); }}><option value="">Semua bulan ({totalAll})</option>{months.map(([month, count]) => <option key={month} value={month}>{month} ({count})</option>)}</select></label><input placeholder="Cari nomor lambung, status, atau referensi…" value={fq} onChange={(e) => { setFq(e.target.value); setFPage(1); }} style={{ maxWidth: 300 }} /><span className="muted">Menampilkan {visibleFindings.length} dari {fTotal} data</span></div>
      <div className="table-wrap"><table className="mtable dt-table"><thead><tr><th>Tanggal / referensi</th><th>Bus / operator</th><th>Data regulator</th><th>Data operator</th><th>Status pelanggaran / tindakan</th></tr></thead><tbody>
        {visibleFindings.map((r) => {
          const noViolation = r.clarification;
          const shownStatus = noViolation ? "Klarifikasi Diajukan (gugur dari penetapan)" : r.status;
          return <tr key={r.id}>
            <td>{r.date}{r.time ? <><br /><small>{r.time}</small></> : null}<br /><small>{r.sourceCode || "Tanpa referensi"}</small></td>
            <td><b>{r.fleet}</b><br /><small>{r.mappedOperator}</small>{canManage && (!r.busId || r.operator==="Vendor Outsourcing SDM") && <select aria-label={"Pemetaan bus "+r.fleet} value={r.busId??""} onChange={async e=>{
                const res=await fetchJson("/api/spm/findings/"+r.id,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({busId:e.target.value})});
                if(res.error)setDecideError(prev=>({...prev,[r.id]:res.message??res.error}));else await refresh();
              }}><option value="">Pilih bus fisik</option>{buses.filter(b=>r.operator!=="Vendor Outsourcing SDM" || b.operator?.trim().toUpperCase()==="PT AMI").map(b=><option key={b.id} value={b.id}>{b.hull_no??b.no_polisi} · {b.no_polisi}</option>)}</select>}</td>
            <td><div>{r.dishub || "Data regulator belum tersedia"}</div><small>Durasi perbaikan: {durationClock(r.dishubDurationMin)}</small></td>
            <td><div>{r.operatorData || "Menunggu laporan operator"}</div><small>Durasi perbaikan: {durationClock(r.operatorDurationMin)}</small>{noViolation && <div className="small-text">Klarifikasi diajukan; gugur dari penetapan</div>}</td>
            <td><SpmStatusBadge status={shownStatus} />{decideBusy[r.id] && <div className="small-text muted" role="status">Menyimpan…</div>}
              <div className="spm-decision-actions"><button type="button" className="btn" disabled={!canManage || noViolation || r.status === "Disetujui" || decideBusy[r.id]} onClick={() => void decide(r.id, "Disetujui")}>Disetujui</button><button type="button" className="btn" disabled={!canManage || noViolation || r.status === "Disanggah" || decideBusy[r.id]} onClick={() => void decide(r.id, "Disanggah")}>Disanggah</button></div>
              {decideError[r.id] && <div className="small-text" role="alert" style={{ color: "var(--danger, #dc2626)" }}>Gagal menyimpan: {decideError[r.id]} — status dikembalikan.</div>}
              <input aria-label={`Penjelasan ${r.id}`} value={explanations[r.id] ?? ""} placeholder="Catatan rekonsiliasi" disabled={!canManage || explainBusy[r.id]} onChange={(e) => setExplanations((all) => ({ ...all, [r.id]: e.target.value }))} onBlur={() => void saveExplanation(r.id)} />
              {explainBusy[r.id] && <div className="small-text muted" role="status">Menyimpan…</div>}
              {explainError[r.id] && <div className="small-text" role="alert" style={{ color: "var(--danger, #dc2626)" }}>Gagal menyimpan: {explainError[r.id]}</div>}
            </td>
          </tr>;
        })}
        {!visibleFindings.length && <tr><td colSpan={5}>{fq.trim() || fMonth ? "Tidak ada data yang cocok dengan filter." : "Belum ada data rekonsiliasi tersimpan."}</td></tr>}
      </tbody></table></div>
      <SpmPager page={fPage} per={fPer} total={fTotal} onPage={setFPage} onPer={setFPer} />
      <p className="muted">Batas OP-006: durasi perbaikan operator kosong atau &lt; 03:00 berstatus Klarifikasi Diajukan (gugur dari penetapan). Tepat 03:00 atau lebih masuk pemeriksaan; baris yang tidak memenuhi unsur berstatus Rejected (GUGUR). Hanya yang Disetujui dihitung sebagai denda.</p>
    </section>
    <section className="card spm-panel">
      <div className="spm-report-head"><div><h2>Rekap Pelanggaran</h2><p className="muted small-text">Rekap temuan berstatus Disetujui per operator dan bulan, sebelum berita acara.</p></div>
        <div className="spm-filters"><label>Bulan<select value={activeSummaryMonth} onChange={(e) => setSummaryMonth(e.target.value)}><option value="">Pilih bulan</option>{summaryMonths.map((month) => <option key={month} value={month}>{month}</option>)}</select></label><button type="button" className="btn primary" disabled={!activeSummaryMonth || reportBusy} onClick={() => void downloadClarificationReport(activeSummaryMonth)}>{reportBusy ? "Membuat laporan…" : "Unduh surat klarifikasi + lampiran"}</button></div>
      </div>
      <div className="table-wrap"><table className="mtable dt-table"><thead><tr><th>Bulan</th><th>Operator dari nomor lambung</th><th>Kode</th><th>Jumlah pelanggaran disetujui</th><th>Nilai denda</th></tr></thead><tbody>
        {visibleSummary.map((row) => <tr key={`${row.month}-${row.operator}-${row.code}`}><td>{row.month}</td><td>{row.operator}</td><td>{row.code}</td><td>{row.count}</td><td>{idr(row.total)}</td></tr>)}
        {!visibleSummary.length && <tr><td colSpan={5}>Belum ada temuan yang disetujui untuk diringkas.</td></tr>}
      </tbody></table></div>
      <p className="muted small-text">Nilai denda dihitung dari tarif pelanggaran dan kuantitas yang tersimpan. Temuan yang belum disetujui, Klarifikasi Diajukan, atau Rejected (GUGUR) tidak masuk total ini.</p>
    </section>
  </>;
}

export function PenaltiesPrototype({canManage}:{canManage:boolean}) {
  const [findings, setFindings] = useState<SpmFinding[]>([]);
  const [summaryRows,setSummaryRows]=useState<{year:string;code:string;count:number;total:string}[]>([]);
  const [penalties, setPenalties] = useState<Penalty[]>([]);
  const [rates, setRates] = useState<SpmRate[]>([]);
  const [period, setPeriod] = useState(String(new Date().getFullYear()));
  const [message, setMessage] = useState("");
  const [generating, setGenerating] = useState(false);
  const [pPage, setPPage] = useState(1);
  const [pPer, setPPer] = useState(25);

  const refresh = useCallback(async () => {
    const [f, p, r] = await Promise.all([fetchJson("/api/spm/findings"), fetchJson("/api/spm/penalties"), fetchJson("/api/spm/rates")]);
    setFindings(f.findings ?? []); setPenalties(p.penalties ?? []); setSummaryRows(p.summary??[]); setRates(r.rates ?? []);
  }, []);
  useEffect(() => { refresh().catch(() => {}); }, [refresh]);

  const rateFor = (code: string) => rates.find((x) => x.kode_pelanggaran === code);
  const verifiedRows = findings.filter((r) => r.status === "Disetujui" && r.date.startsWith(period));
  const unmapped = verifiedRows.filter((r) => r.mappedOperator === "Belum terklasifikasi");
  const yearPenalties = penalties.filter((p) => p.date.startsWith(period));
  const penalizedIds = new Set(yearPenalties.map((p) => p.findingId));
  const pendingCount = verifiedRows.filter((r) => r.eligible && !penalizedIds.has(r.id)).length;

  const summary=summaryRows.filter(r=>r.year===period);
  const countFor = (code: string, op: string) => yearPenalties.filter((p) => p.code === code && (op === "Vendor Outsourcing SDM" ? p.operator === "Vendor Outsourcing SDM" : p.operator === op)).length;

  async function generate() {
    setGenerating(true);
    try {
      const res = await fetchJson("/api/spm/penalties", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ year: period }) });
      if (res.error) { setMessage(`Gagal membuat penetapan: ${res.error}. Pastikan akun Anda punya akses tulis SPM.`); return; }
      setMessage(`Penetapan dibuat: ${res.created} snapshot baru · ${res.skippedExisting} sudah ada · ${res.skippedNoRate} dilewati (tarif belum ada nominal).`);
      await refresh();
    } finally { setGenerating(false); }
  }
  const [docBusy, setDocBusy] = useState<Record<string, boolean>>({});
  const [docError, setDocError] = useState<Record<string, string>>({});

  async function setDocStatus(id: string, docStatus: string) {
    // Pola anti-gagal yang sama dengan decide() (Irisan 5): optimistis
    // + rollback + alasan bila PATCH ditolak.
    const prev = penalties.find((x) => x.id === id)?.docStatus;
    if (!prev || docBusy[id]) return;
    setDocError((e) => ({ ...e, [id]: "" }));
    setDocBusy((b) => ({ ...b, [id]: true }));
    setPenalties((a) => a.map((x) => (x.id === id ? { ...x, docStatus } : x)));
    try {
      const res = await fetchJson(`/api/spm/penalties/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ docStatus }) });
      if (res?.error) throw new Error(typeof res.error === "string" ? res.error : "Gagal menyimpan status dokumen.");
    } catch (err) {
      setPenalties((a) => a.map((x) => (x.id === id ? { ...x, docStatus: prev } : x)));
      setDocError((e) => ({ ...e, [id]: err instanceof Error ? err.message : "Gagal menyimpan status dokumen." }));
    } finally {
      setDocBusy((b) => ({ ...b, [id]: false }));
    }
  }
  function exportSummary() {
    const body = [["kode", "pelanggaran", "tarif_rp", "basis", "jumlah", "total"], ...summary.map((s) => { const rate = rateFor(s.code); return [s.code, rate?.deskripsi_pelanggaran ?? "", String(rate?.amount ?? ""), rate?.basis_pengenaan ?? "", String(s.count), String(s.total)]; })].map((r) => r.map((v) => `"${v.replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", body], { type: "text/csv;charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = `denda-spm-${period}.csv`; a.click(); URL.revokeObjectURL(url);
  }

  return <>
    <h1 className="section-title">Denda</h1>
    <p className="subtitle">Penetapan denda dari hasil rekonsiliasi yang disetujui — snapshot tarif tersimpan permanen.</p>
    <label className="spm-filters">Tahun<input type="number" value={period} onChange={(e) => { setPeriod(e.target.value); setPPage(1); }} /></label>
    {unmapped.length > 0 && <div className="spm-banner warn">{unmapped.length} temuan Disetujui belum dapat ditetapkan karena prefix armadanya belum terklasifikasi.</div>}
    {message && <p role="status">{message}</p>}
    <p><button className="btn primary" disabled={!canManage || generating || pendingCount === 0} onClick={generate}>{generating ? "Membuat…" : `Buat penetapan dari Disetujui terpetakan (${pendingCount})`}</button> · {yearPenalties.length} snapshot tersimpan <button className="btn ghost" onClick={() => window.print()}>Cetak ringkasan</button> <button className="btn ghost" onClick={exportSummary}>Ekspor CSV</button></p>
    <section className="card spm-panel"><h2>Ringkasan global per jenis pelanggaran</h2><div className="table-wrap"><table className="mtable dt-table"><thead><tr><th>Jenis pelanggaran</th><th>Besaran dari master</th><th>Basis pengenaan</th><th>Jumlah</th><th>Total</th></tr></thead><tbody>{summary.map((s) => { const rate = rateFor(s.code); return <tr key={s.code}><td>{s.code} · {rate?.deskripsi_pelanggaran}</td><td>{idr(rate?.amount??"0")}</td><td>{rate?.basis_pengenaan}</td><td>{s.count}</td><td>{idr(s.total)}</td></tr>; })}{!summary.length && <tr><td colSpan={5}>Belum ada penetapan pada periode ini.</td></tr>}</tbody></table></div><p className="muted">Nominal snapshot memakai kuantitas temuan (bawaan 1 unit pengenaan); basis seperti per lokasi/hari/item dapat diatur lewat kuantitas temuan sebelum penetapan.</p></section>
    <section className="card spm-panel"><h2>Rincian per operator · hitungan insiden</h2><div className="table-wrap"><table className="mtable dt-table"><thead><tr><th>Jenis</th><th>Tarif/basis</th><th>PT AMI</th><th>PT JTT</th><th>Vendor Outsourcing SDM</th><th>Total insiden</th><th>Nominal</th></tr></thead><tbody>{summary.map((s) => { const rate = rateFor(s.code); return <tr key={s.code}><td>{s.code}</td><td>{idr(rate?.amount??"0")} · {rate?.basis_pengenaan}</td><td>{countFor(s.code, "PT AMI")}</td><td>{countFor(s.code, "PT JTT")}</td><td>{countFor(s.code, "Vendor Outsourcing SDM")}</td><td>{s.count}</td><td>{idr(s.total)}</td></tr>; })}{!summary.length && <tr><td colSpan={7}>Belum ada penetapan pada periode ini.</td></tr>}</tbody></table></div></section>
    <section className="card spm-panel spm-report"><h2>Detail penetapan & snapshot tarif</h2><div className="table-wrap"><table className="mtable dt-table"><thead><tr><th>Ref rekonsiliasi</th><th>Tanggal / armada</th><th>Operator terpetakan</th><th>Kode pelanggaran</th><th>Nominal snapshot</th><th>Basis</th><th>Status dokumen</th></tr></thead><tbody>{yearPenalties.slice((pPage - 1) * pPer, pPage * pPer).map((p) => <tr key={p.id}><td>{p.sourceRef}</td><td>{p.date} · {p.fleet}</td><td>{p.operator}</td><td>{p.code}</td><td>{idr(p.amount)}</td><td>{p.basis}</td><td><select aria-label={`Status dokumen ${p.id}`} value={p.docStatus} disabled={!canManage || p.docStatus==="Finalized" || docBusy[p.id]} onChange={(e) => setDocStatus(p.id, e.target.value)}>{PENALTY_DOC_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>{docBusy[p.id] && <div className="small-text muted" role="status">Menyimpan…</div>}{docError[p.id] && <div className="small-text" role="alert" style={{ color: "var(--danger, #dc2626)" }}>Gagal menyimpan: {docError[p.id]} — dikembalikan.</div>}</td></tr>)}{!yearPenalties.length && <tr><td colSpan={7}>Belum ada snapshot penetapan. Klik tombol buat penetapan setelah ada temuan Disetujui.</td></tr>}</tbody></table></div><SpmPager page={pPage} per={pPer} total={yearPenalties.length} onPage={setPPage} onPer={setPPer} /><p className="muted">Snapshot tidak berubah saat master tarif berubah. Berita Acara per operator dicetak dari ringkasan ini.</p></section>
  </>;
}
