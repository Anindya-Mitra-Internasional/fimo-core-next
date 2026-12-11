import {withRequestFeedback} from '@/lib/page-feedback';
import type { ClaimRow } from "@/lib/claim-server";
import Link from "next/link";
import { requireContext, claimRead } from "@/lib/claim-server";

import { CLAIM_STATUS_LABELS, MONTH_NAMES } from "@/lib/claim";
import { formatRupiah } from "@/lib/branding";
import ClaimKanban from "@/components/dashboard/ClaimKanban";
import type { KanbanCardItem } from "@/components/dashboard/Kanban";

/**
 * Kanban Klaim (Irisan 5): klaim dikelompokkan per status. Geser kartu =
 * transisi yang sama dengan halaman detail (submit / review APPROVE,
 * REQUEST_REVISION + catatan, REJECT, COMPLETE) lengkap dengan audit
 * claim.submit / claim.review. Tujuan yang ditawarkan disaring status +
 * hak akun (submit / verify / approve); server tetap penentu akhir.
 */
async function ClaimKanbanPage() {
  const ctx = await requireContext("claim.claim.view");
  const {claims}=await claimRead<{claims:ClaimRow[]}>('claims');
  const items: KanbanCardItem[] = (claims ?? []).map((c) => ({
    id: c.id,
    title: c.claim_number,
    subtitle: c.operator_name,
    meta: `Periode ${MONTH_NAMES[c.period_month - 1]} ${c.period_year} · ${formatRupiah(c.calculated_subsidy)}`,
    href: `/claim/${c.id}`,
    statusKey: CLAIM_STATUS_LABELS[c.status] ? c.status : "DRAFT",
  }));

  const canSubmit = ctx.permissions.includes("claim.claim.submit");
  const canVerify = ctx.permissions.includes("claim.claim.verify");
  const canApprove = ctx.permissions.includes("claim.claim.approve");
  const canMove = canSubmit || canVerify || canApprove;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Kanban Klaim</h1>
          <p className="subtitle">
            Geser kartu antar status untuk memproses klaim — atau pakai “Pindah ke…” di tiap kartu (HP &amp; keyboard).
            Minta revisi selalu meminta catatan dulu; semua perpindahan tercatat di audit.
          </p>
        </div>
        <Link className="btn ghost" href="/claim/list">
          ← Daftar klaim
        </Link>
      </div>
      {!canMove && (
        <p className="notice">Anda hanya bisa melihat — memindah kartu butuh izin submit, verifikasi, atau persetujuan klaim.</p>
      )}
      <ClaimKanban items={items} canMove={canMove} canSubmit={canSubmit} canVerify={canVerify} canApprove={canApprove} />
    </>
  );
}

export default withRequestFeedback(ClaimKanbanPage);
