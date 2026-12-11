import {withRequestFeedback} from '@/lib/page-feedback';
import ActionForm from '@/components/ActionForm';
import type { Masters } from "@/lib/claim-server";
import Link from "next/link";

import { requireContext, claimRead } from "@/lib/claim-server";
import { MONTH_NAMES } from "@/lib/claim";

async function NewClaimPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; year?: string; page?: string; per?: string; sort?: string; dir?: string; err?: string }>;
}) {
  await requireContext("claim.claim.view");
  await requireContext("claim.claim.create");
  const sp = await searchParams;
  const filters = new URLSearchParams();
  for (const key of ["q", "status", "year", "page", "per", "sort", "dir"] as const) {
    const value = sp[key];
    if (value) filters.set(key, value);
  }
  const listHref = filters.size ? `/claim/list?${filters}` : "/claim/list";
  const {vehicles,regulations}=await claimRead<Masters>('master?form=new');
  const [year,month]=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date()).split('-');
  return (
    <ActionForm className="card" method="post" action={filters.size ? `/api/claim/claims?${filters}` : "/api/claim/claims"} style={{ marginBottom: 18 }}>
      <h3 style={{ marginTop: 0 }}>Pengajuan Klaim Baru</h3>
      {sp.err && <div role="alert" className="notice err">{sp.err}</div>}
      <div className="form-grid">
        <label>Jenis Kendaraan
          <select name="vehicle_type_id" required defaultValue="">
            <option value="" disabled>Pilih kendaraan</option>
            {(vehicles ?? []).map((v) => <option key={v.id} value={v.id}>{v.name} ({v.code})</option>)}
          </select>
        </label>
        <label>Versi Regulasi
          <select name="regulation_version_id" required defaultValue="">
            <option value="" disabled>Pilih regulasi</option>
            {(regulations ?? []).map((r) => <option key={r.id} value={r.id}>{r.title} ({r.code})</option>)}
          </select>
        </label>
        <label>Bulan Periode
          <select name="period_month" defaultValue={month}>
            {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </label>
        <label>Tahun Periode
          <input name="period_year" type="number" defaultValue={year} required />
        </label>
        <label>Operator Angkutan
          <input name="operator_name" required placeholder="PT Jogja Tugu Trans" />
        </label>
        <label>Nama PIC
          <input name="pic_name" placeholder="Nama penanggung jawab" />
        </label>
        <label>Jabatan PIC
          <input name="pic_position" placeholder="Jabatan" />
        </label>
        <label>Profit (%)
          <input name="profit_percentage" type="number" step="0.01" defaultValue={7} readOnly />
        </label>
      </div>
      <p className="kpi-note">Item biaya dibuat otomatis dari kategori input pada Master Data untuk kombinasi regulasi + kendaraan ini.</p>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn" type="submit">Buat Klaim</button>
        <Link className="btn secondary" href={listHref}>Batal</Link>
      </div>
    </ActionForm>
  );
}

export default withRequestFeedback(NewClaimPage);
