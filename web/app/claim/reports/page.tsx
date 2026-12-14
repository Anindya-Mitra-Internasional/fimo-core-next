import {withRequestFeedback} from '@/lib/page-feedback';
import ActionForm from '@/components/ActionForm';

import {requireContext,claimRead,type ClaimRow} from "@/lib/claim-server";
import { formatRupiah } from "@/lib/branding";
import { CLAIM_STATUS_LABELS, MONTH_NAMES } from "@/lib/claim";

async function ClaimReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  await requireContext("claim.reports.view");
  const {claims,periods}=await claimRead<{claims:ClaimRow[];periods:{period:string;claim_count:number;operational:string;requested:string;disbursed:string;fines:string;monitoring_net:string}[]}>("claims?scope=reports");
  const years=[...new Set(periods.map(p=>Number(p.period.slice(0,4))))].sort((a,b)=>b-a);
  const year=Number((await searchParams).year),selectedYear=years.includes(year)?year:years[0];
  const groups=new Map(periods.filter(r=>Number(r.period.slice(0,4))===selectedYear).map(r=>[r.period,r]));
  const statusCounts=new Map<string,number>();for(const c of claims.filter(c=>c.period_year===selectedYear))statusCounts.set(c.status,(statusCounts.get(c.status)??0)+1);
  return (
    <>
      <div className="card" style={{ marginBottom: 18 }}>
        <h3 style={{ marginTop: 0 }}>Rekap per Periode</h3>
        {years.length > 0 && <ActionForm method="get" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <label htmlFor="claim-report-year">Tahun</label>
          <select id="claim-report-year" name="year" defaultValue={selectedYear ?? ""}>
            {years.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
          <button className="btn small" type="submit">Tampilkan</button>
        </ActionForm>}
        <div className="table-scroll" role="region" tabIndex={0} aria-label="Rekap klaim per periode">
        <table className="mtable">
          <thead><tr><th>Periode</th><th>Jumlah Klaim</th><th>Total Biaya Operasional</th><th>Total Subsidi Diajukan</th><th>Subsidi Cair (profit 7%)</th><th>Denda SPM</th><th>Netto Monitoring</th></tr></thead>
          <tbody>
            {[...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, g]) => {
              const [y, m] = key.split("-");
              return (
                <tr key={key}>
                  <td className="m-main">{MONTH_NAMES[Number(m) - 1]} {y}</td>
                  <td data-label="Jumlah klaim">{g.claim_count}</td>
                  <td data-label="Biaya operasional">{formatRupiah(g.operational)}</td>
                  <td data-label="Subsidi diajukan">{formatRupiah(g.requested)}</td><td data-label="Subsidi cair (profit 7%)">{formatRupiah(g.disbursed)}</td><td data-label="Denda SPM">{formatRupiah(g.fines)}</td><td data-label="Netto monitoring">{formatRupiah(g.monitoring_net)}</td>
                </tr>
              );
            })}
            {groups.size === 0 && <tr><td colSpan={7} className="kpi-note">Belum ada data klaim.</td></tr>}
          </tbody>
        </table>
        </div>
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Distribusi Status</h3>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {Object.keys(CLAIM_STATUS_LABELS).map((st) => (
            <span key={st} className="tag" style={{ padding: "6px 12px", fontSize: 13 }}>
              {CLAIM_STATUS_LABELS[st]}: <strong>{statusCounts.get(st) ?? 0}</strong>
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

export default withRequestFeedback(ClaimReportsPage);
