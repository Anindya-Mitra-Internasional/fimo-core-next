import {withRequestFeedback} from '@/lib/page-feedback';
import type { ClaimRow } from "@/lib/claim-server";
import Link from "next/link";

import { requireContext, claimRead } from "@/lib/claim-server";
import { formatRupiah } from "@/lib/branding";
import { MONTH_NAMES } from "@/lib/claim";
import { ClaimStatusBadge } from "@/components/datatable/StatusBadge";

async function ClaimVerifyPage() {
  await requireContext("claim.claim.verify");
  const {claims}=await claimRead<{claims:ClaimRow[]}>('claims?scope=verify');
  return (
    <div className="card dt-wrap">
      <h3 style={{ margin: "14px 14px 0" }}>Antrean Verifikasi & Persetujuan</h3>
      <table className="dt-table">
        <thead><tr><th>Nomor</th><th>Operator</th><th>Periode</th><th>Status</th><th>Versi</th><th>Subsidi Diajukan</th><th>Subsidi Terverifikasi</th><th>Tidak Cair</th><th></th></tr></thead>
        <tbody>
          {(claims ?? []).map((c) => (
            <tr key={c.id}>
              <td>{c.claim_number}</td>
              <td>{c.operator_name}</td>
              <td>{MONTH_NAMES[c.period_month - 1]} {c.period_year}</td>
              <td><ClaimStatusBadge status={c.status} /></td>
              <td>v{c.current_version}</td>
              <td className="dt-num">{formatRupiah(c.calculated_subsidy)}</td>
              <td className="dt-num">{c.calculated_verified_subsidy === null || c.calculated_verified_subsidy === undefined ? "—" : formatRupiah(c.calculated_verified_subsidy)}</td>
              <td className="dt-num">{c.calculated_verified_subsidy === null || c.calculated_verified_subsidy === undefined ? "—" : formatRupiah(c.unpaid)}</td>
              <td><Link href={`/claim/${c.id}`}>Periksa →</Link></td>
            </tr>
          ))}
          {(claims ?? []).length === 0 && <tr><td colSpan={9} className="kpi-note">Antrean kosong — tidak ada klaim menunggu verifikasi/persetujuan.</td></tr>}
        </tbody>
      </table>
      <p className="kpi-note">Aksi Setujui memakai izin claim.claim.approve; Minta Revisi / Tolak memakai claim.claim.verify — dikerjakan di halaman detail klaim, transisi status dijaga database.</p>
    </div>
  );
}

export default withRequestFeedback(ClaimVerifyPage);
