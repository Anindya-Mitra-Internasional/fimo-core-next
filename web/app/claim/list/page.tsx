import {withRequestFeedback} from '@/lib/page-feedback';
import Link from "next/link";

import {requireContext,claimRead,type ClaimRow} from "@/lib/claim-server";
import { formatRupiah } from "@/lib/branding";
import { CLAIM_STATUS_LABELS, MONTH_NAMES } from "@/lib/claim";
import { DataTable } from "@/components/datatable/DataTable";
import { TableToolbar } from "@/components/datatable/TableToolbar";
import { TablePagination } from "@/components/datatable/TablePagination";
import { BulkSelection } from "@/components/datatable/BulkSelection";
import { ClaimStatusBadge } from "@/components/datatable/StatusBadge";
import { parseTableParams, type DataTableColumn } from "@/components/datatable/types";

const SORT_COLUMNS: Record<string, string> = {
  nomor: "claim_number",
  operator: "operator_name",
  status: "status",
  biaya: "total_operational_cost",
  subsidi: "calculated_subsidy",
};

async function ClaimListPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; ok?: string; err?: string; q?: string; page?: string; per?: string; sort?: string; dir?: string; year?: string }>;
}) {
  const ctx = await requireContext("claim.claim.view");
  const sp = await searchParams;
  const parsed = parseTableParams(sp, { defaultPer: 25 });


  const searchPat=sp.q?.trim().toLowerCase()??'';
  // Filter status boleh berisi beberapa status dipisah koma (mis. tautan
  // KPI "Disetujui" = APPROVED,COMPLETED) — nilai tak dikenal dibuang.
  const statusList = (sp.status ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s in CLAIM_STATUS_LABELS);
  const yearFilter = /^\d{4}$/.test(sp.year ?? "") ? Number(sp.year) : null;

  let loadError:Error|null=null;
  let source:ClaimRow[]=[];
  try {source=(await claimRead<{claims:ClaimRow[]}>('claims')).claims;} catch(error){if(!(error instanceof Error)||'digest' in error)throw error;loadError=error;}
  const filtered=source.filter(c=>(!statusList.length||statusList.includes(c.status)) && (!yearFilter||c.period_year===yearFilter)
    && (!searchPat||[c.claim_number,c.operator_name].some(v=>v.toLowerCase().includes(searchPat))));
  const key=SORT_COLUMNS[parsed.sort??''] as keyof ClaimRow|undefined;
  if(parsed.sort==='periode'||key)filtered.sort((a,b)=>{
    const value=(c:ClaimRow)=>parsed.sort==='periode'?String(c.period_year*100+c.period_month):String(c[key!]??'');
    const cmp=value(a).localeCompare(value(b),'id',{numeric:true});
    return parsed.dir==='asc'?cmp:-cmp;
  });
  const total=filtered.length,maxPage=Math.max(1,Math.ceil(total/parsed.per)),page=Math.min(maxPage,parsed.page),state={...parsed,page};
  const rows=filtered.slice((page-1)*parsed.per,page*parsed.per);
  const canCreate = ctx.permissions.includes("claim.claim.create");
  const filters = new URLSearchParams();
  for (const key of ["q", "status", "year", "page", "per", "sort", "dir"] as const) {
    const value = sp[key];
    if (value) filters.set(key, value);
  }
  const createHref = filters.size ? `/claim/new?${filters}` : "/claim/new";

  const params: Record<string, string | undefined> = {
    q: sp.q, status: sp.status, year: sp.year, sort: sp.sort, dir: sp.dir,
    per: String(state.per), page: String(state.page),
  };
  const hasActiveFilter = Boolean(sp.q?.trim() || statusList.length > 0 || yearFilter);

  const columns: DataTableColumn<ClaimRow>[] = [
    { key: "nomor", header: "Nomor", sortable: true, main: true, render: (c) => <Link href={`/claim/${c.id}`}>{c.claim_number}</Link> },
    { key: "operator", header: "Operator", sortable: true, render: (c) => c.operator_name },
    { key: "periode", header: "Periode", sortable: true, render: (c) => `${MONTH_NAMES[c.period_month - 1]} ${c.period_year}` },
    { key: "status", header: "Status", sortable: true, render: (c) => <ClaimStatusBadge status={c.status} /> },
    { key: "versi", header: "Versi", hideable: true, render: (c) => `v${c.current_version}` },
    { key: "biaya", header: "Biaya Operasional", sortable: true, align: "right", hideable: true, render: (c) => formatRupiah(c.total_operational_cost) },
    { key: "subsidi", header: "Subsidi", sortable: true, align: "right", hideable: true, render: (c) => formatRupiah(c.calculated_subsidy) },
  ];

  return (
    <>
      {sp.ok && <div className="notice ok">{sp.ok}</div>}
      {sp.err && <div className="notice err">{sp.err}</div>}

      <p style={{ display: "flex", gap: 8 }}>
        {canCreate && <Link className="btn primary" href={createHref}>Buat Klaim</Link>}
        <Link className="btn ghost" href="/claim/kanban">Kanban</Link>
      </p>

      <BulkSelection tableId="claim-list-table" copyLabel="Salin nomor klaim" />
      <div className="card dt-wrap">
        {/* Filter aktif terlihat (Irisan 1): staf yang datang dari KPI
            melihat persis filter apa yang diterapkan pada daftar ini. */}
        {hasActiveFilter && (
          <div className="active-filters" role="status">
            <span>Filter aktif:</span>
            {statusList.map((s) => (
              <span key={s} className="chip">{CLAIM_STATUS_LABELS[s]}</span>
            ))}
            {yearFilter && <span className="chip">Tahun {yearFilter}</span>}
            {sp.q?.trim() && <span className="chip">Cari: “{sp.q.trim()}”</span>}
            <Link href="/claim/list">Hapus filter</Link>
          </div>
        )}
        <TableToolbar
          basePath="/claim/list"
          params={params}
          searchPlaceholder="Cari nomor klaim atau operator…"
          filters={[{
            name: "status",
            label: "Status",
            options: [
              { value: "", label: "Semua status" },
              // Bila filter multi-status aktif (tautan KPI "Disetujui"),
              // tampilkan sebagai satu opsi gabungan supaya dropdown tidak
              // kosong — menggantinya menavigasi ke status tunggal itu.
              ...(statusList.length > 1
                ? [{ value: sp.status!, label: statusList.map((s) => CLAIM_STATUS_LABELS[s]).join(" + ") }]
                : []),
              ...Object.entries(CLAIM_STATUS_LABELS).map(([value, label]) => ({ value, label })),
            ],
          }]}
          columns={columns.filter((c) => c.hideable).map((c) => ({ key: c.key, header: c.header }))}
          tableId="claim-list-table"
        />
        {/* Tiga keadaan dibedakan (Irisan 3, Codex #3): gagal memuat
            (kotak galat berisi alasan) / filter kosong / belum ada klaim
            sama sekali — jangan lagi satu pesan untuk semuanya. */}
        {loadError ? (
          <div className="notice err" role="alert">
            <strong>Gagal memuat daftar klaim.</strong> {loadError.message} — Coba muat ulang halaman. Bila terus gagal, periksa koneksi atau hubungi admin.
          </div>
        ) : (
          <>
            <DataTable
              id="claim-list-table"
              columns={columns}
              rows={rows}
              rowKey={(c) => c.id}
              basePath="/claim/list"
              params={params}
              state={state}
              selectable
              copyKey={(c) => c.claim_number}
              emptyState={hasActiveFilter ? (
                <>Tidak ada klaim yang cocok dengan filter ini. <Link href="/claim/list">Hapus filter</Link> untuk melihat semua klaim.</>
              ) : (
                <>Belum ada klaim. {canCreate ? <>Buat pengajuan pertama dari tombol <strong>Buat Klaim</strong> di atas.</> : "Minta admin membuat pengajuan pertama."}</>
              )}
            />
            <TablePagination basePath="/claim/list" params={params} state={state} total={total} />
          </>
        )}
      </div>
    </>
  );
}

export default withRequestFeedback(ClaimListPage);
