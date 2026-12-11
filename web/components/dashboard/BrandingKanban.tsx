"use client";
import {clientFetch} from '@/lib/client-request';

import Kanban, { type KanbanCardItem, type KanbanMoveResult, type KanbanTarget } from "./Kanban";
import { BOOKING_STATUSES, formatStatusBreakdown } from "@/lib/branding";
const BRANDING_STATUS_COLORS: Record<string, string> = {
  BOOKING: "#d97706",
  PROSES: "#2563eb",
  BERJALAN: "#177245",
  SELESAI: "#64748b",
};

/**
 * Kanban Branding per nomor referensi (v2.9.4): SATU kartu = SATU grup
 * transaksi. Kolom = status mayoritas bus di grup (seri → stage paling
 * awal). Pindah kartu memakai route bulk POST
 * /api/branding/bookings/group-status {group_key, status}: SEMUA bus
 * non-SELESAI di grup pindah ke tahap tujuan dalam satu UPDATE atomik;
 * bus yang efektif SELESAI dilewati. Audit tetap per bus. Grup yang
 * semua busnya efektif SELESAI terkunci di kolom SELESAI (tidak ada
 * tujuan yang ditawarkan; server juga menolak bila dicoba langsung).
 */

const STAGE_LABELS: Record<string, string> = {
  BOOKING: "Booking",
  PROSES: "Proses",
  BERJALAN: "Berjalan",
  SELESAI: "Selesai",
};

const ERR_TEXT: Record<string, string> = {
  "history-hanya-lihat": "Grup sudah selesai — hanya bisa dilihat, tidak bisa diubah statusnya.",
  izin: "Anda tidak punya izin mengubah status booking.",
  gagal: "Gagal menyimpan di server.",
  konflik: "Konflik armada — bus sudah punya booking aktif lain.",
};

export default function BrandingKanban({ items, canMove }: { items: KanbanCardItem[]; canMove: boolean }) {
  const columns = BOOKING_STATUSES.map((key) => ({
    key,
    label: STAGE_LABELS[key] ?? key,
    color: BRANDING_STATUS_COLORS[key] ?? "#64748b",
  }));

  function targetsFor(item: KanbanCardItem): KanbanTarget[] {
    if (!canMove) return [];
    // SELESAI = muara: semua bus grup efektif selesai, jadi tidak ada
    // tujuan yang ditawarkan (server menolak bila dicoba langsung).
    if (item.statusKey === "SELESAI") return [];
    return BOOKING_STATUSES.filter((k) => k !== item.statusKey).map((key) => ({
      key,
      label: STAGE_LABELS[key] ?? key,
    }));
  }

  async function onMove(itemId: string, targetKey: string): Promise<KanbanMoveResult> {
    let res: Response;
    try {
      res = await clientFetch(`/api/bookings/${itemId}/group-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skip_completed: true, status: targetKey }),
      });
    } catch {
      return { ok: false, error: "Tidak dapat menghubungi server." };
    }
    let json: { ok?: boolean; error?: string; moved?: number; skipped?: number; statusCounts?: Record<string, number> };
    try {
      json = (await res.json()) as typeof json;
    } catch {
      return { ok: false, error: `Server menolak (HTTP ${res.status}).` };
    }
    if (!res.ok || !json.ok) {
      const code = json.error ?? "";
      return { ok: false, error: ERR_TEXT[code] ?? (code ? `Server menolak (${code}).` : `Server menolak (HTTP ${res.status}).`) };
    }
    // Segarkan rincian status kartu dari hitungan server (bus SELESAI
    // tetap di tempatnya; sisanya kini di tahap tujuan).
    const counts = json.statusCounts ?? {};
    return {
      ok: true,
      updatedItem: { detail: formatStatusBreakdown(counts), statusCounts: counts },
    };
  }

  return <Kanban columns={columns} items={items} targetsFor={targetsFor} onMove={onMove} canMove={canMove} />;
}
