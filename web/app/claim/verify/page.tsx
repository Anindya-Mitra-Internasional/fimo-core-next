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
    <div className="card">
      <h3>Antrean Verifikasi & Persetujuan</h3>
      <div className="table-scroll" role="region" aria-label="Antrean klaim" tabIndex={0}>
      <table className="mtable dt-table">
        <thead><tr><th>Nomor</th><th>Operator</th><th>Periode</th><th>Status</th><th>Versi</th><th>Subsidi Diajukan</th><th>Subsidi Terverifikasi</th><th>Tidak Cair</th><th></th></tr></thead>
        <tbody>
          {(claims ?? []).map((c) => (
            <tr key={c.id}>
              <td data-label="Nomor">{c.claim_number}</td>
              <td data-label="Operator">{c.operator_name}</td>
              <td data-label="Periode">{MONTH_NAMES[c.period_month - 1]} {c.period_year}</td>
              <td data-label="Status"><ClaimStatusBadge status={c.status} /></td>
              <td data-label="Versi">v{c.current_version}</td>
              <td data-label="Subsidi diajukan" className="dt-num">{formatRupiah(c.calculated_subsidy)}</td>
              <td data-label="Subsidi terverifikasi" className="dt-num">{c.calculated_verified_subsidy === null || c.calculated_verified_subsidy === undefined ? "—" : formatRupiah(c.calculated_verified_subsidy)}</td>
              <td data-label="Tidak cair" className="dt-num">{c.calculated_verified_subsidy === null || c.calculated_verified_subsidy === undefined ? "—" : formatRupiah(c.unpaid)}</td>
              <td data-label="Aksi"><Link href={`/claim/${c.id}`}>Periksa →</Link></td>
            </tr>
          ))}
          {(claims ?? []).length === 0 && <tr><td colSpan={9} className="kpi-note">Antrean kosong — tidak ada klaim menunggu verifikasi/persetujuan.</td></tr>}
        </tbody>
      </table></div>
      <p className="kpi-note">Pilih Periksa untuk membuka rincian dan melihat tindakan yang tersedia sesuai hak akses Anda.</p>
    </div>
  );
}

export default withRequestFeedback(ClaimVerifyPage);
