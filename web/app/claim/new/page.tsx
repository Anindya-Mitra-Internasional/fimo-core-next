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
  const staff = await requireContext("claim.claim.create");
  const sp = await searchParams;
  const filters = new URLSearchParams();
  for (const key of ["q", "status", "year", "page", "per", "sort", "dir"] as const) {
    const value = sp[key];
    if (value) filters.set(key, value);
  }
  const listHref = filters.size ? `/claim/list?${filters}` : "/claim/list";
  const {vehicles,regulations}=await claimRead<Masters>('master?form=new');
  const [year,month]=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date()).split('-');
  const missing = [
    !vehicles.length && "jenis kendaraan",
    !regulations.length && "versi regulasi",
  ].filter(Boolean).join(" dan ");
  return (
    <ActionForm className="card" method="post" action={filters.size ? `/api/claim/claims?${filters}` : "/api/claim/claims"} style={{ marginBottom: 18 }}>
      <h3 style={{ marginTop: 0 }}>Pengajuan Klaim Baru</h3>
      {sp.err && <div role="alert" className="notice err">{sp.err}</div>}
      {missing && (
        <div className="alert warn" role="status">
          Belum ada {missing} aktif. Minta pengelola master melengkapinya sebelum membuat klaim.{" "}
          {staff.permissions.includes("claim.master.view") && <Link href="/claim/master">Buka Master Data Klaim</Link>}
        </div>
      )}
      <fieldset className="staff-fields" disabled={!!missing}>
        <legend>Dasar perhitungan</legend>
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
          <select name="period_month" defaultValue={Number(month)}>
            {MONTH_NAMES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </label>
        <label>Tahun Periode
          <input name="period_year" type="number" min={2020} max={9999} defaultValue={year} required />
        </label>
      </fieldset>
      <fieldset className="staff-fields" disabled={!!missing}>
        <legend>Operator dan penanggung jawab</legend>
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
      </fieldset>
      <p className="kpi-note">Setelah draft dibuat, lengkapi biaya dan bukti sesuai kendaraan dan regulasi yang dipilih.</p>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn primary" type="submit" disabled={!!missing}>Buat Klaim</button>
        <Link className="btn secondary" href={listHref}>Batal</Link>
      </div>
    </ActionForm>
  );
}

export default withRequestFeedback(NewClaimPage);
