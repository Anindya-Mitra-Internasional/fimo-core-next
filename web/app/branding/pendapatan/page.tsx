import {withRequestFeedback} from '@/lib/page-feedback';
import Link from "next/link";
import {apiRequest} from "@/lib/bus";
import { MonthRecapTable } from "@/components/laporan/MonthRecapTable";
import { todayJakarta, type MonthRecapRow } from "@/lib/laporan";

/**
 * Menu Rekap Pendapatan (v2.8.9, ralat owner 25 Nov 2026): HANYA
 * Rekap Pendapatan per Bulan, dibagi per tahun (tombol tahun di
 * header kartu). Alokasi Revenue Bulanan DICABUT dari halaman ini —
 * route PDF Alokasi DIHAPUS 28 Nov 2026 (perintah owner).
 * Laporan kedua grup ini adalah Rekap Bus Branding (/branding/rekap-bus).
 */
async function RekapPendapatanPage({
  searchParams,
}: {
  searchParams: Promise<{ myear?: string; month?: string }>;
}) {
  const sp = await searchParams;
  const response=await apiRequest('/branding/recap/months');
  if(!response.ok)throw new Error("Gagal memuat rekap pendapatan.");
  const allMonths=await response.json() as MonthRecapRow[];
  const mYears = [...new Set(allMonths.map((r) => Number(r.key.slice(0, 4))))].sort((a, b) => a - b);
  const curYear = Number(todayJakarta().slice(0, 4));
  const myear = mYears.includes(Number(sp.myear))
    ? Number(sp.myear)
    : mYears.includes(curYear) ? curYear : mYears[mYears.length - 1] ?? curYear;
  const months = allMonths.filter((r) => r.key.startsWith(String(myear)));
  const grandTotal = months[0]?.year_total ?? "0";

  return (
    <div className="card dt-wrap laporan-anim">
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: "14px 14px 0", flexWrap: "wrap" }}>
        <div>
          <h3 style={{ margin: 0 }}>Rekap Pendapatan per Bulan</h3>
          <p className="muted small-text" style={{ margin: "4px 0 6px" }}>
            Termin mengikuti bulan jatuh tempo sampai laporan disimpan, lalu masuk ke bulan laporan bersama dendanya. Referensi lama tanpa jadwal memakai alokasi bulanan.
            Buka rincian bulan untuk melihat referensi dan status klaim.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {mYears.map((y) => (
            <Link key={y} aria-current={y === myear ? "page" : undefined} className={`btn ghost small${y === myear ? " primary" : ""}`} href={`/branding/pendapatan?myear=${y}`}>
              {y}
            </Link>
          ))}
          {months.length > 0 && <a className="btn primary small" href={`/api/branding/recap/months/export?year=${myear}`} download>Export PDF</a>}
        </div>
      </div>
      <MonthRecapTable key={sp.month ?? myear} initialMonth={sp.month} rows={months} grandTotal={grandTotal} totalLabel={`Total tahun ${myear}`} />
    </div>
  );
}
export default withRequestFeedback(RekapPendapatanPage);
