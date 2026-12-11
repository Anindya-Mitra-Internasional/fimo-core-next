"use client";
import {clientFetch} from '@/lib/client-request';

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { AlertTriangle, BadgeCheck, CircleDollarSign, FileCheck2, FileClock, ShieldAlert } from "lucide-react";
import { todayJakarta } from "@/lib/branding";
import { type SpmFinding, type SpmRate } from "@/lib/spm";
import { rateToViolationRate, type ViolationRate } from "./spm-data";
import { SpmPager } from "./SpmPager";
import { SpmStatusBadge } from "@/components/datatable/StatusBadge";

const money = (n: string|number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n as number);

interface PenaltyLite { findingId: string; docStatus: string }

export default function SpmPrototype() {
  const [findings, setFindings] = useState<SpmFinding[]>([]);
  const [rates, setRates] = useState<ViolationRate[]>([]);
  const [penalties, setPenalties] = useState<PenaltyLite[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [period, setPeriod] = useState(todayJakarta().slice(0,4));
  const [month, setMonth] = useState(todayJakarta().slice(5,7));
  const [operator, setOperator] = useState("Semua operator");
  const [category, setCategory] = useState("Semua pelanggaran");
  const [tPage, setTPage] = useState(1);
  const [tSort, setTSort] = useState<{ key: "date" | "fleet" | "type" | "status" | "tarif"; dir: 1 | -1 } | null>(null);
  const toggleTSort = (key: "date" | "fleet" | "type" | "status" | "tarif") => {
    setTSort((prev) => (prev?.key === key ? { key, dir: prev.dir === 1 ? -1 : 1 } : { key, dir: 1 }));
    setTPage(1);
  };
  const tSortMark = (key: string) => (tSort?.key === key ? (tSort.dir === 1 ? " ↑" : " ↓") : "");
  const [tPer, setTPer] = useState(25);
  useEffect(() => { setTPage(1); }, [month, period, operator, category]);

  useEffect(() => {
    let alive = true;
    Promise.all([
      clientFetch("/api/spm/findings").then((r) => r.json()),
      clientFetch("/api/spm/rates").then((r) => r.json()),
      clientFetch("/api/spm/penalties").then((r) => r.json()),
    ]).then(([f, r, p]) => {
      if (!alive) return;
      setFindings(f.findings ?? []);
      setRates(((r.rates ?? []) as SpmRate[]).map(rateToViolationRate));
      setPenalties(p.penalties ?? []);
      setLoaded(true);
    }).catch(() => setLoaded(true));
    return () => { alive = false; };
  }, []);

  type Totals={annual:{month:number;total:string;count:number;height:number}[];operators:Record<string,{total:string;width:number}>;categories:Record<string,string>;total:string;ytd:string};
  const [totals,setTotals]=useState<Totals|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    let current=true;
    const qs=new URLSearchParams({year:period,month});
    if(operator!=="Semua operator")qs.set("operator",operator);
    if(category!=="Semua pelanggaran")qs.set("code",category);
    setTotals(null);setError("");
    clientFetch("/api/spm/overview?"+qs).then(async r=>{if(!r.ok)throw Error();return r.json();})
      .then(data=>{if(current)setTotals(data);}).catch(()=>{if(current)setError("Gagal memuat nilai denda.");});
    return ()=>{current=false;};
  },[period,month,operator,category]);
  const amountFor=(code:string)=>rates.find(r=>r.kode_pelanggaran===code)?.besar_denda_rp||"0";
  const yearRows=findings.filter(r=>r.date.startsWith(period) && (operator==="Semua operator" || r.operator===operator) && (category==="Semua pelanggaran" || r.type===category));
  const rows = yearRows.filter((r) => r.date.slice(5, 7) === month);
  const sortedRows = tSort
    ? [...rows].sort((a, b) => {
        const val = (r: (typeof rows)[number]): string | number => {
          switch (tSort.key) {
            case "date": return r.date;
            case "fleet": return r.fleet;
            case "type": return r.type;
            case "status": return r.status;
            case "tarif": return amountFor(r.type);
          }
        };
        const va = val(a);
        const vb = val(b);
        const cmp = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "id-ID",{numeric:tSort.key==="tarif"});
        return cmp * tSort.dir;
      })
    : rows;
  const approved = rows.filter((r) => r.eligible);
  const byRate = rates.filter((r) => r.jenis_data === "OPERASIONAL").map((rate) => ({ rate, count: approved.filter((r) => r.type === rate.kode_pelanggaran).length })).filter((x) => x.count);
  const annual=(totals?.annual??[]).map(r=>({...r,label:new Date(2000,r.month-1,1).toLocaleDateString("id-ID",{month:"short"})}));
  const total=totals?.total??"0";
  const finalizedIds = new Set(penalties.filter((p) => p.docStatus === "Finalized").map((p) => p.findingId));
  const doneCount = rows.filter((r) => finalizedIds.has(r.id)).length;
  const kpis: [string, string | number, ReactNode][] = [
    [`Total Denda ${new Date(Number(period), Number(month) - 1, 1).toLocaleDateString("id-ID", { month: "long" })}`, money(total), <CircleDollarSign key="i" />],
    ["Total Denda Tahun Berjalan", money(totals?.ytd??"0"), <CircleDollarSign key="i" />],
    ["Total Pelanggaran", rows.length, <AlertTriangle key="i" />],
    ["Total Denda PT AMI", money(totals?.operators["PT AMI"]?.total??"0"), <CircleDollarSign key="i" />],
    ["Total Denda PT JTT", money(totals?.operators["PT JTT"]?.total??"0"), <CircleDollarSign key="i" />],
    ["Total Denda Vendor Outsourcing SDM", money(totals?.operators["Vendor Outsourcing SDM"]?.total??"0"), <CircleDollarSign key="i" />],
    ["Dokumen Menunggu Proses", rows.filter((r) => r.status !== "Disetujui").length, <FileClock key="i" />],
    ["Dokumen Selesai", doneCount, <FileCheck2 key="i" />],
  ];
  const categories = [...new Set(findings.map((r) => r.type))];
  const anyUnverified = rates.some((r) => r.status_data !== "TERVERIFIKASI");
  return <div className="spm-demo">{error && <p role="alert">{error}</p>}
    {anyUnverified && <div className="spm-banner"><ShieldAlert size={18} /><span><b>Tarif belum terverifikasi</b> — master tarif berasal dari CSV sumber dan belum diverifikasi ke dokumen resmi. Nominal bersifat indikatif sampai tarif resmi dimasukkan di menu Besaran Denda.</span></div>}
    <div className="spm-filters"><label>Bulan<select value={month} onChange={(e) => setMonth(e.target.value)}>{Array.from({ length: 12 }, (_, i) => { const value = String(i + 1).padStart(2, "0"); return <option key={value} value={value}>{new Date(2000, i, 1).toLocaleDateString("id-ID", { month: "long" })}</option>; })}</select></label><label>Tahun<input type="number" min="2000" max="2100" value={period} onChange={(e) => setPeriod(e.target.value)} /></label><label>Operator<select value={operator} onChange={(e) => setOperator(e.target.value)}>{["Semua operator", "PT AMI", "PT JTT", "Vendor Outsourcing SDM", "Belum terklasifikasi"].map((x) => <option key={x}>{x}</option>)}</select></label><label>Jenis pelanggaran<select value={category} onChange={(e) => setCategory(e.target.value)}><option>Semua pelanggaran</option>{categories.map((x) => <option key={x}>{x}</option>)}</select></label></div>
    <section className="spm-kpis">{kpis.map(([label, value, icon]) => <article className="card spm-kpi" key={label}><span>{icon}</span><small>{label}</small><strong>{value}</strong></article>)}</section>
    <section className="spm-dashboard-grid"><article className="card spm-panel"><h2>Tren Denda Bulanan</h2><p className="muted">Total temuan Disetujui memakai tarif master saat ini per satu unit pengenaan.</p><div className="spm-bars" role="img" aria-label="Grafik tren denda bulanan">{annual.map((x) => <div className="spm-bar-col" key={x.label} title={`${x.label}: ${money(x.total)} · ${x.count} pelanggaran`}><strong>{x.height?new Intl.NumberFormat("id-ID",{notation:"compact"}).format(x.total as unknown as number):"—"}</strong><div className="spm-bar" style={{ height: `${Math.max(4, x.height)}%` }} /><small>{x.label}</small></div>)}</div></article>
      <article className="card spm-panel"><h2>Distribusi Kategori <span className="tag">berdasarkan nominal</span></h2>{byRate.length ? <div className="spm-category-list">{byRate.map(({ rate, count }) => <div key={rate.kode_pelanggaran}><span><i />{rate.kode_pelanggaran} · {rate.deskripsi_pelanggaran}</span><b>{money(totals?.categories[rate.kode_pelanggaran]??"0")}</b></div>)}</div> : <p className="muted">Belum ada temuan Disetujui untuk filter ini.</p>}<div className="spm-dashboard-total">Total estimasi · {money(total)}</div></article></section>
    <section className="spm-dashboard-grid"><article className="card spm-panel"><h2>Perbandingan Operator</h2>{["PT AMI", "PT JTT", "Vendor Outsourcing SDM", "Belum terklasifikasi"].map((name) => { const op=totals?.operators[name]; return <div className="spm-operator-row" key={name}><span>{name}</span><div><i style={{ width: `${op?Math.max(2,op.width):0}%` }} /></div><b>{money(op?.total??"0")}</b></div>; })}</article><article className="card spm-panel"><h2>Status Dokumen</h2>{[["Menunggu Rekonsiliasi", rows.filter((r) => ["Pending Review", "Unmatched"].includes(r.status)).length], ["Menunggu Verifikasi", rows.filter((r) => ["Matched", "Requires Clarification"].includes(r.status)).length], ["Klarifikasi Diajukan", rows.filter((r) => r.status === "Klarifikasi Diajukan").length], ["Menunggu Finalisasi", approved.length], ["Selesai", doneCount], ["Tidak Terbukti", rows.filter((r) => r.status === "Rejected").length], ["Disanggah", rows.filter((r) => r.status === "Disanggah").length]].map(([label, count]) => <div className="spm-status-row" key={String(label)}><span>{label}</span><b>{count}</b></div>)}</article></section>
    <section className="card spm-panel"><h2>Temuan bulan terpilih</h2><div className="table-wrap"><table className="mtable dt-table"><thead><tr><th><button type="button" className="dt-sort-btn" onClick={() => toggleTSort("date")}>Tanggal{tSortMark("date")}</button></th><th><button type="button" className="dt-sort-btn" onClick={() => toggleTSort("fleet")}>Armada{tSortMark("fleet")}</button></th><th>Operator terpetakan</th><th><button type="button" className="dt-sort-btn" onClick={() => toggleTSort("type")}>Jenis{tSortMark("type")}</button></th><th><button type="button" className="dt-sort-btn" onClick={() => toggleTSort("status")}>Status{tSortMark("status")}</button></th><th><button type="button" className="dt-sort-btn" onClick={() => toggleTSort("tarif")}>Tarif master{tSortMark("tarif")}</button></th><th>Sumber</th></tr></thead><tbody>{sortedRows.slice((tPage - 1) * tPer, tPage * tPer).map((r) => <tr key={r.id}><td>{r.date}</td><td>{r.fleet}</td><td>{r.mappedOperator}</td><td>{r.type}</td><td><SpmStatusBadge status={r.status} /></td><td>{money(amountFor(r.type))}</td><td>{r.sourceCode || "Impor Dishub"}</td></tr>)}{!rows.length && <tr><td colSpan={7}>{loaded ? "Belum ada temuan tersimpan untuk filter ini. Impor CSV Dishub di menu Rekonsiliasi." : "Memuat data…"}</td></tr>}</tbody></table></div><SpmPager page={tPage} per={tPer} total={rows.length} onPage={setTPage} onPer={setTPer} /><p className="muted"><BadgeCheck size={14} /> Hanya temuan Disetujui yang dapat masuk penetapan di menu Denda.</p></section>
  </div>;
}
