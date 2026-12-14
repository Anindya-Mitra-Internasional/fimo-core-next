import {withRequestFeedback} from '@/lib/page-feedback';
import Link from "next/link";
import { ClipboardList, FileCheck2, FilePlus2, FileWarning, BadgeCheck, Wallet } from "lucide-react";

import { requireContext } from "@/lib/claim-server";
import { formatRupiah } from "@/lib/branding";
import { CLAIM_STATUS_LABELS, MONTH_NAMES } from "@/lib/claim";
import {claimRead,type ClaimRow} from "@/lib/claim-server";
import { BarChart, CLAIM_STATUS_COLORS, DashCard, Donut, KpiCard } from "@/components/dashboard/Dash";

// Overview Klaim — financial claims management (adaptasi design system
// Tabler, MIT). Semua angka dari data aktual klaim; nominal diajukan dan
// disetujui ditampilkan terpisah dengan label status yang jelas.

const ACTION_LABELS: Record<string, string> = {
  "claim.create": "Pengajuan dibuat",
  "claim.update": "Pengajuan diubah",
  "claim.submit": "Pengajuan dikirim",
  "claim.review": "Verifikasi diproses",
  "claim.approve": "Klaim disetujui",
  "claim.reject": "Klaim ditolak",
  "claim.revision": "Klaim dikembalikan untuk revisi",
  "claim.complete": "Klaim diselesaikan",
  "claim.delete": "Pengajuan dihapus",
};

const METRIC_TONES={totalKlaim:'blue',inReview:'amber',disetujuiCount:'green',perluRevisi:'red',subsidiDiajukan:'violet',subsidiDisetujui:'teal'} as const;
async function ClaimOverview(){
  const ctx=await requireContext('claim.dashboard.view');
  const {claims:rows,totals,audit}=await claimRead<{claims:ClaimRow[];totals:{year:number;requested:string;approved:string};audit:{action:string;created_at:string;entity_type?:string}[]}>('claims?scope=overview');
  const year=totals.year,totalExact=rows.length,exactRows=rows;
  const byStatus=new Map<string,number>();
  for(const c of rows)byStatus.set(c.status,(byStatus.get(c.status)??0)+1);
  const queueRows=rows.slice().reverse();
  const inReview = byStatus.get("IN_REVIEW") ?? 0;
  const submitted = byStatus.get("SUBMITTED") ?? 0;
  const approvedCount = (byStatus.get("APPROVED") ?? 0) + (byStatus.get("COMPLETED") ?? 0);
  const revision = byStatus.get("REVISION_REQUIRED") ?? 0;
  const yearRows = exactRows.filter((c) => c.period_year === year);
  const {requested:diajukanYear,approved:disetujuiYear}=totals;
  const canCreate = ctx.permissions.includes("claim.claim.create") || ctx.permissions.includes("claim.claim.edit");

  // Antrean verifikasi (Irisan 3, Codex #3): klaim yang benar-benar
  // menunggu verifikator, tertua dulu — dari query antrean khusus di
  // atas (exact, bukan turunan sampel 500).
  const waitingDays = (createdAt: string) =>
    Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / 86_400_000));
  const queue = (queueRows ?? []) as typeof rows;
  const inReviewQueue = queue.filter((c) => c.status === "IN_REVIEW");
  const revisionQueue = queue.filter((c) => c.status === "REVISION_REQUIRED");

  const trendCounts = MONTH_NAMES.map((_, i) => yearRows.filter((c) => c.period_month === i + 1).length);
  const trendLabels = MONTH_NAMES.map((n) => n.slice(0, 3));
  const donut = Object.keys(CLAIM_STATUS_LABELS).map((s) => ({
    label: CLAIM_STATUS_LABELS[s],
    value: byStatus.get(s) ?? 0,
    color: CLAIM_STATUS_COLORS[s],
  }));
  const todayLabel = new Date().toLocaleDateString("id-ID", { timeZone:"Asia/Jakarta", weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="dash-v2">
      <div className="page-head">
        <div>
          <h1>Overview</h1>
          <p className="subtitle">Klaim Subsidi — pengelolaan pengajuan dan verifikasi dari data aktual.</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span className="muted small-text">{todayLabel}</span>
          {canCreate && (
            <Link className="btn primary small" href="/claim/new">
              <FilePlus2 size={14} /> Buat Pengajuan
            </Link>
          )}
        </div>
      </div>

      <div className="dash-grid">
        <KpiCard span={4} label="Total Pengajuan" icon={ClipboardList} tone={METRIC_TONES.totalKlaim} num={totalExact ?? rows.length} note="seluruh klaim tercatat" spark={trendCounts} delay={0.02} href="/claim/list" />
        <KpiCard span={4} label="Dalam Verifikasi" icon={FileCheck2} tone={METRIC_TONES.inReview} num={inReview} note="Status IN_REVIEW; klaim SUBMITTED belum diproses ditampilkan terpisah di Dashboard Utama" spark={trendCounts} delay={0.06} href="/claim/list?status=IN_REVIEW" />
        <KpiCard span={4} label="Disetujui" icon={BadgeCheck} tone={METRIC_TONES.disetujuiCount} num={approvedCount} note="status Disetujui / Selesai" delay={0.1} href="/claim/list?status=APPROVED,COMPLETED" />
        <KpiCard span={4} label="Perlu Revisi" icon={FileWarning} tone={METRIC_TONES.perluRevisi} num={revision} note="dikembalikan ke operator" delay={0.14} href="/claim/list?status=REVISION_REQUIRED" />
        <KpiCard span={4} label={`Subsidi Diajukan ${year}`} icon={Wallet} tone={METRIC_TONES.subsidiDiajukan} value={formatRupiah(diajukanYear)} note="semua status, periode tahun berjalan" delay={0.18} href={`/claim/list?year=${year}`} />
        <KpiCard span={4} label={`Subsidi Disetujui ${year}`} icon={Wallet} tone={METRIC_TONES.subsidiDisetujui} value={formatRupiah(disetujuiYear)} note="hanya status Disetujui / Selesai" delay={0.22} href={`/claim/list?status=APPROVED,COMPLETED&year=${year}`} />
      </div>

      {/* Antrean tindakan dulu (Irisan 3, Codex #3): verifikator langsung
          ke klaim yang perlu diperiksa — tiap baris menaut ke detail klaim. */}
      <div className="dash-grid">
        <DashCard span={8} title="Antrean Verifikasi" sub={`${inReview} klaim menunggu verifikasi — tertua dulu`} action={<Link href="/claim/list?status=IN_REVIEW" className="small-text">Lihat antrean</Link>}>
          {inReviewQueue.length === 0 ? (
            <p className="kpi-note">Tidak ada klaim menunggu verifikasi.</p>
          ) : (
            <div className="bento-list">
              {inReviewQueue.slice(0, 6).map((c) => (
                <Link key={c.id} className="bento-row" href={`/claim/${c.id}`}>
                  <i className="bento-dot" style={{ background: "#d97706" }} />
                  <span className="bento-main"><b>{c.claim_number} — {c.operator_name}</b><span>Periode {MONTH_NAMES[c.period_month - 1]} {c.period_year} · {formatRupiah(c.calculated_subsidy)}</span></span>
                  <b className="bento-num">{waitingDays(c.created_at)} hari</b>
                </Link>
              ))}
            </div>
          )}
          {inReviewQueue.length > 6 && <p className="kpi-note">+{inReviewQueue.length - 6} antrean lainnya — lihat di Daftar Klaim.</p>}
        </DashCard>
        <DashCard span={4} title="Perlu Revisi" sub={`${revision} klaim dikembalikan ke operator`} action={<Link href="/claim/list?status=REVISION_REQUIRED" className="small-text">Lihat revisi</Link>}>
          {revisionQueue.length === 0 ? (
            <p className="kpi-note">Tidak ada klaim yang perlu revisi.</p>
          ) : (
            <div className="bento-list">
              {revisionQueue.slice(0, 6).map((c) => (
                <Link key={c.id} className="bento-row" href={`/claim/${c.id}`}>
                  <i className="bento-dot" style={{ background: "#dc2626" }} />
                  <span className="bento-main"><b>{c.claim_number} — {c.operator_name}</b><span>Periode {MONTH_NAMES[c.period_month - 1]} {c.period_year} · {formatRupiah(c.calculated_subsidy)}</span></span>
                  <b className="bento-num">{waitingDays(c.created_at)} hari</b>
                </Link>
              ))}
            </div>
          )}
          {revisionQueue.length > 6 && <p className="kpi-note">+{revisionQueue.length - 6} revisi lainnya — lihat di Daftar Klaim.</p>}
        </DashCard>
      </div>

      <div className="dash-grid">
        <DashCard span={8} title={`Tren Pengajuan ${year}`} sub="Jumlah klaim per bulan periode (bukan tanggal input)">
          <BarChart
            labels={trendLabels}
            series={[{ name: "Pengajuan", color: "#b97f14", values: trendCounts }]}
          />
          {rows.length === 0 && <p className="kpi-note">Belum ada klaim pada data saat ini.</p>}
        </DashCard>
        <DashCard span={4} title="Status Klaim" sub="Distribusi seluruh status pengajuan (hitungan exact)">
          <Donut data={donut} centerValue={String(totalExact ?? rows.length)} centerLabel="klaim" />
        </DashCard>
      </div>

      <div className="dash-grid">
        <DashCard span={8} title="Klaim Terbaru" sub="Pengajuan terakhir dibuat"
          action={<Link href="/claim/list" className="small-text">Semua klaim →</Link>}>
          {rows.length === 0 ? (
            <p className="kpi-note">Belum ada klaim. Buat pengajuan pertama dari menu Daftar Klaim — pastikan pohon kategori biaya sudah terisi di Master Data.</p>
          ) : (
            <div className="table-scroll" role="region" tabIndex={0} aria-label="Klaim terbaru">
              <table>
                <thead><tr><th>Nomor</th><th>Operator</th><th>Periode</th><th>Status</th><th>Subsidi</th></tr></thead>
                <tbody>
                  {rows.slice(0, 8).map((c) => (
                    <tr key={c.id}>
                      <td><Link href={`/claim/${c.id}`}>{c.claim_number}</Link></td>
                      <td>{c.operator_name}</td>
                      <td>{MONTH_NAMES[c.period_month - 1]} {c.period_year}</td>
                      <td><span className="tag">{CLAIM_STATUS_LABELS[c.status]}</span></td>
                      <td>{formatRupiah(c.calculated_subsidy)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DashCard>

        <DashCard span={4} title="Aktivitas Verifikasi Terbaru" sub="Dari audit trail modul Klaim">
          {(audit ?? []).length === 0 ? (
            <p className="kpi-note">Belum ada aktivitas tercatat di audit trail.</p>
          ) : (
            <div className="table-scroll" role="region" tabIndex={0} aria-label="Aktivitas verifikasi terbaru">
              <table>
                <tbody>
                  {(audit ?? []).map((a, i) => (
                    <tr key={i}>
                      <td>
                        <strong style={{ fontSize: 13 }}>{ACTION_LABELS[a.action] ?? a.action}</strong>
                        <div className="muted small-text">{a.entity_type ?? "klaim"}</div>
                      </td>
                      <td className="small-text muted" style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                        {new Date(a.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}{" "}
                        {new Date(a.created_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DashCard>
      </div>
    </div>
  );
}

export default withRequestFeedback(ClaimOverview);
