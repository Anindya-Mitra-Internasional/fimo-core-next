import {withRequestFeedback} from '@/lib/page-feedback';
import Link from "next/link";
import { staffContext,apiRequest } from "@/lib/bus";
import type { BrandingTransactionRow } from "@/components/dashboard/BrandingTransactionTable";
import {
  BOOKING_STATUSES,
  effectiveStatus,
  formatRupiah,
  formatStatusBreakdown,
  majorityStatus,
} from "@/lib/branding";
import BrandingKanban from "@/components/dashboard/BrandingKanban";
import type { KanbanCardItem } from "@/components/dashboard/Kanban";

/**
 * Kanban Branding per nomor referensi (v2.9.4): SATU kartu = SATU grup
 * transaksi (transaction_id || reference_no || TANPA-REFERENSI-id).
 * Kartu menampilkan ref, brand/company, periode, jumlah bus, total grup
 * (snapshot sudah diskalakan Override Total via applyAdjustments), dan
 * rincian status per bus. Kolom = status mayoritas; seri → stage paling
 * awal. Geser kartu = SEMUA bus non-SELESAI di grup pindah (route bulk
 * /api/branding/bookings/group-status); bus SELESAI tidak bisa keluar.
 * Grup yang semua busnya efektif SELESAI terkunci di kolom SELESAI.
 * Tanpa branding.booking.manage, kartu tidak bisa dipindah.
 */
async function BrandingKanbanPage() {
  const ctx=await staffContext();
  const r=await apiRequest('/bookings');
  if(!r.ok)throw new Error("Gagal memuat Kanban.");
  const rows=await r.json() as (BrandingTransactionRow & {created_at:string})[];
  const canMove = ctx.permissions.includes("branding.booking.manage");

  interface Group {
    key: string;
    brand: string;
    company: string | null;
    referenceNo: string | null;
    start: string;
    end: string;
    count: number;
    total: string;
    counts: Record<string, number>;
    latest: string;
  }
  const groups = new Map<string, Group>();
  for (const b of rows) {
    const eff = effectiveStatus(b.status, b.end_date);
    const key = b.transaction_id || b.id;
    const g = groups.get(key) ?? {
      key,
      brand: b.brand_name,
      company: b.company_name,
      referenceNo: b.reference_no,
      start: b.start_date,
      end: b.end_date,
      count: 0,
      total: b.group_total,
      counts: {} as Record<string, number>,
      latest: b.created_at,
    };
    g.count += 1;
    g.counts[eff] = (g.counts[eff] ?? 0) + 1;
    if (b.start_date < g.start) g.start = b.start_date;
    if (b.end_date > g.end) g.end = b.end_date;
    if (b.created_at > g.latest) g.latest = b.created_at;
    groups.set(key, g);
  }

  const items: KanbanCardItem[] = [...groups.values()]
    .sort((a, b) => b.latest.localeCompare(a.latest))
    .map((g) => {
      const majority = majorityStatus(g.counts);
      return {
        id: g.key,
        title: g.brand,
        subtitle: `${g.company ?? "-"} · ${g.referenceNo ?? "Tanpa referensi"}`,
        meta: `${g.start} s.d. ${g.end} · ${g.count} bus · ${formatRupiah(g.total)}`,
        detail: formatStatusBreakdown(g.counts),
        href: g.referenceNo
          ? `/branding/bookings?ref=${encodeURIComponent(g.referenceNo)}`
          : "/branding/bookings",
        statusKey: BOOKING_STATUSES.includes(majority as (typeof BOOKING_STATUSES)[number])
          ? majority
          : "BOOKING",
        statusCounts: g.counts,
      };
    });

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Kanban Branding</h1>
          <p className="subtitle">
            Satu kartu = satu grup transaksi (nomor referensi). Geser kartu antar tahap untuk mengubah status
            seluruh bus di grup — atau pakai “Pindah ke…” di tiap kartu (HP &amp; keyboard).
            Bus yang sudah selesai tidak ikut pindah; grup yang semua busnya sudah selesai tidak bisa pindah keluar.
          </p>
        </div>
        <Link className="btn ghost" href="/branding/bookings">
          ← Daftar booking
        </Link>
      </div>
      {!canMove && (
        <p className="notice">Anda hanya bisa melihat — memindah kartu butuh izin branding.booking.manage.</p>
      )}
      <BrandingKanban items={items} canMove={canMove} />
    </>
  );
}
export default withRequestFeedback(BrandingKanbanPage);
