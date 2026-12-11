"use client";
import {clientFetch} from '@/lib/client-request';

import Kanban, { type KanbanCardItem, type KanbanMoveResult, type KanbanTarget } from "./Kanban";
import { CLAIM_STATUS_LABELS } from "@/lib/claim";
import { CLAIM_STATUS_COLORS } from "./Dash";

/**
 * Kanban Klaim (Irisan 5): kolom = status klaim (7 tahap). Pindah kartu
 * memakai API & aturan transisi yang sudah ada di
 * POST /api/claim/claims/[id] — submit / review (APPROVE,
 * REQUEST_REVISION + catatan, REJECT, COMPLETE) — lengkap dengan audit
 * claim.submit / claim.review yang sama seperti halaman detail. Tujuan
 * yang ditawarkan disaring status + hak akun; server tetap penentu akhir
 * (percobaan paksa ditolak -> rollback + alasan).
 */

const CLAIM_ORDER = ["DRAFT", "SUBMITTED", "IN_REVIEW", "REVISION_REQUIRED", "APPROVED", "REJECTED", "COMPLETED"] as const;

interface ClaimKanbanProps {
  items: KanbanCardItem[];
  canMove: boolean;
  canSubmit: boolean;
  canVerify: boolean;
  canApprove: boolean;
}

export default function ClaimKanban({ items, canMove, canSubmit, canVerify, canApprove }: ClaimKanbanProps) {
  const columns = CLAIM_ORDER.map((key) => ({
    key,
    label: CLAIM_STATUS_LABELS[key] ?? key,
    color: CLAIM_STATUS_COLORS[key] ?? "#64748b",
  }));

  function targetsFor(item: KanbanCardItem): KanbanTarget[] {
    if (!canMove) return [];
    const out: KanbanTarget[] = [];
    switch (item.statusKey) {
      case "DRAFT":
        if (canSubmit) out.push({ key: "IN_REVIEW", label: "Ajukan untuk verifikasi" });
        break;
      case "SUBMITTED":
        // Tidak ada aksi API yang memindahkan SUBMITTED (submit hanya dari
        // DRAFT/REVISION_REQUIRED) — kartu tampil tapi tak bisa pindah.
        break;
      case "IN_REVIEW":
        if (canApprove) out.push({ key: "APPROVED", label: "Setujui" });
        if (canVerify) {
          out.push({ key: "REVISION_REQUIRED", label: "Minta revisi", needsNote: true, noteLabel: "Alasan revisi (wajib, tercatat di audit)" });
          out.push({ key: "REJECTED", label: "Tolak" });
        }
        break;
      case "REVISION_REQUIRED":
        if (canSubmit) out.push({ key: "IN_REVIEW", label: "Ajukan ulang" });
        break;
      case "APPROVED":
        if (canApprove) out.push({ key: "COMPLETED", label: "Tandai selesai" });
        break;
      default:
        break;
    }
    return out;
  }

  async function onMove(itemId: string, targetKey: string, note?: string): Promise<KanbanMoveResult> {
    const form = new FormData();
    if (targetKey === "IN_REVIEW") {
      form.set("_action", "submit");
    } else if (targetKey === "APPROVED") {
      form.set("_action", "review");
      form.set("review_action", "APPROVE");
    } else if (targetKey === "REVISION_REQUIRED") {
      form.set("_action", "review");
      form.set("review_action", "REQUEST_REVISION");
      form.set("review_notes", note ?? "");
    } else if (targetKey === "REJECTED") {
      form.set("_action", "review");
      form.set("review_action", "REJECT");
    } else if (targetKey === "COMPLETED") {
      form.set("_action", "review");
      form.set("review_action", "COMPLETE");
    } else {
      return { ok: false, error: `Tujuan ${targetKey} tidak dikenal.` };
    }
    let res: Response;
    try {
      res = await clientFetch(`/api/claim/claims/${itemId}`, { method: "POST", body: form });
    } catch {
      return { ok: false, error: "Tidak dapat menghubungi server." };
    }
    if (!res.ok) return { ok: false, error: `Server menolak (HTTP ${res.status}).` };
    try {
      const q = new URL(res.url).searchParams;
      if (q.get("ok")) return { ok: true, updatedItem: targetKey === "REJECTED" ? {statusKey:"REVISION_REQUIRED"} : undefined };
      const err = q.get("err");
      if (err) return { ok: false, error: decodeURIComponent(err) };
    } catch {
      // URL tak terurai — anggap gagal dengan aman.
    }
    return { ok: false, error: "Server menolak perpindahan tanpa alasan." };
  }

  return <Kanban columns={columns} items={items} targetsFor={targetsFor} onMove={onMove} canMove={canMove} />;
}
