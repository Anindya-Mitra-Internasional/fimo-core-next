import Link from "next/link";
import { Plus } from "lucide-react";
import { apiRequest,staffContext } from "@/lib/bus";
import { createBooking } from "./actions";

import { BOOKING_STATUSES, effectiveStatus } from "@/lib/branding";
import { todayJakarta } from "@/lib/branding";
import BusPicker from "@/components/BusPicker";
import CollapsibleSection from "@/components/CollapsibleSection";
import BrandingTransactionTable, { type BrandingBusOption, type BrandingTransactionRow } from "@/components/dashboard/BrandingTransactionTable";

const OK: Record<string, string> = {
  "booking-dibuat": "Booking dibuat.",
  "booking-tanpa-harga": "Booking dibuat, tetapi harga tidak dapat dihitung (snapshot kosong).",
  "booking-diubah": "Booking diperbarui.",
  "booking-dihapus": "Booking dihapus.",
  "status-diubah": "Status booking diubah.",
  "status-referensi-diubah": "Status seluruh bus pada referensi berhasil diperbarui.",
};
const ERR: Record<string, string> = {
  izin: "Anda tidak memiliki izin untuk aksi ini.",
  wajib: "Field wajib belum lengkap.",
  bus: "Bus tidak ditemukan.",
  konflik: "Konflik: bus sudah memiliki booking aktif pada rentang tanggal tersebut.",
  gagal: "Operasi gagal.",
  "gagal-hapus": "Gagal menghapus (mungkin masih dirujuk data lain).",
  "history-hanya-lihat": "Transaksi selesai di History hanya dapat dilihat dan tidak bisa diubah.",
  "referensi-tidak-ditemukan": "Nomor referensi tidak ditemukan.",
  "status-tidak-valid": "Status yang dipilih tidak valid.",
};

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; msg?: string; warn?: string; status?: string; q?: string; lambung?: string; ref?: string; baru?: string; start?: string; end?: string; ending?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await staffContext();
  const canManage = ctx?.permissions.includes("branding.booking.manage") ?? false;
  // Filter periode (Irisan 1): tautan KPI "Booking Aktif" memakai
  // ?start=&end=; "Perlu Perhatian" memakai ?ending=N. Divalidasi ketat.
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const isValidDate = (value: string | undefined) => {
    if (!value || !datePattern.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  const periodStart = isValidDate(sp.start) ? sp.start! : null;
  const periodEnd = isValidDate(sp.end) ? sp.end! : null;
  const hasPeriod = Boolean(periodStart && periodEnd && periodStart <= periodEnd);
  const endingDays = /^\d{1,3}$/.test(sp.ending ?? "") ? Number(sp.ending) : null;
  // Pembangun tautan yang mempertahankan filter periode/berakhir saat
  // pengguna berpindah status atau mereset pencarian.
  const withParams = (patch: Record<string, string | undefined>) => {
    const base: Record<string, string | undefined> = {
      q: sp.q?.trim() || undefined,
      lambung: sp.lambung?.trim() || undefined,
      status: sp.status || undefined,
      start: hasPeriod ? periodStart! : undefined,
      end: hasPeriod ? periodEnd! : undefined,
      ending: endingDays !== null ? String(endingDays) : undefined,
    };
    const merged = { ...base, ...patch };
    const qs = Object.entries(merged)
      .filter(([, v]) => v !== undefined && v !== "")
      .map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`)
      .join("&");
    return qs ? `/branding/bookings?${qs}` : "/branding/bookings";
  };
  const bookingResponse=await apiRequest('/bookings');
  if(!bookingResponse.ok) throw new Error("Gagal membaca booking.");
  let rows=await bookingResponse.json() as BrandingTransactionRow[];
  let buses:BrandingBusOption[]=[];
  if(canManage) {
    const response=await apiRequest('/bookings/choices');
    if(!response.ok) throw new Error("Gagal memuat pilihan bus.");
    buses=await response.json();
  }
  const groupKey = (row: BrandingTransactionRow) => row.transaction_id || row.reference_no || row.id;
  // Filter referensi persis (dari tombol "Lihat transaksi" di Dokumen):
  // tampilkan HANYA grup dengan nomor referensi ini, termasuk yang SELESAI.
  if (sp.ref?.trim()) {
    const refGroups = new Set(
      rows.filter((row) => row.reference_no === sp.ref!.trim()).map(groupKey),
    );
    rows = rows.filter((row) => refGroups.has(groupKey(row)));
  }
  const matchingGroups = new Set(rows
    .filter((row) => sp.status
      ? effectiveStatus(row.status, row.end_date) === sp.status
      : sp.q?.trim() || sp.lambung?.trim() || sp.ref?.trim()
        ? true // pencarian aktif: riwayat SELESAI ikut dicari
        : effectiveStatus(row.status, row.end_date) !== "SELESAI")
    .map(groupKey));
  rows = rows.filter((row) => matchingGroups.has(groupKey(row)));
  if (sp.q?.trim()) {
    const needle = sp.q.trim().toLowerCase();
    const qGroups = new Set(
      rows
        .filter((row) => {
          const bus = (row as unknown as { branding_buses?: { no_polisi?: string; fleet_no?: string; hull_no?: string; route?: string } | null }).branding_buses;
          const hay = [row.brand_name, row.company_name, bus?.no_polisi, bus?.fleet_no, bus?.hull_no, bus?.route]
            .filter(Boolean).join(" ").toLowerCase();
          return hay.includes(needle);
        })
        .map(groupKey),
    );
    rows = rows.filter((row) => qGroups.has(groupKey(row)));
  }
  if (sp.lambung?.trim()) {
    const needle = sp.lambung.trim().toLowerCase();
    const lGroups = new Set(
      rows
        .filter((row) => {
          const bus = (row as unknown as { branding_buses?: { fleet_no?: string } | null }).branding_buses;
          return (bus?.fleet_no ?? "").toLowerCase().includes(needle);
        })
        .map(groupKey),
    );
    rows = rows.filter((row) => lGroups.has(groupKey(row)));
  }
  // Filter periode & berakhir-segera (Irisan 1) — diterapkan di tingkat
  // BARIS (bukan grup) supaya jumlah baris = angka di kartu KPI yang
  // menaut ke sini (definisi kanonik lib/dashboard-kpi.ts).
  if (hasPeriod) {
    rows = rows.filter(
      (row) =>
        effectiveStatus(row.status, row.end_date) !== "SELESAI" &&
        row.start_date <= periodEnd! &&
        row.end_date >= periodStart!,
    );
  }
  if (endingDays !== null && endingDays >= 0) {
    const today = todayJakarta();
    const inDays = (d: string) => Math.round((new Date(d).getTime() - new Date(today).getTime()) / 86400000);
    rows = rows.filter(
      (row) =>
        effectiveStatus(row.status, row.end_date) !== "SELESAI" &&
        inDays(row.end_date) >= 0 &&
        inDays(row.end_date) <= endingDays,
    );
  }
  // Urutan default = terakhir diedit dulu (v2.8.12): aktivitas terakhir grup
  // = max(updated_at booking) vs penyesuaian Nego aktif; dihitung server-side
  // agar urutan benar juga di HTML hasil SSR.
  const lastEdit=Object.fromEntries(rows.map(r=>[groupKey(r),r.last_edit]));
  const adjustments=Object.fromEntries(rows.flatMap(r=>r.adjustment?[[groupKey(r),r.adjustment]]:[]));
  rows.sort((a,b)=>b.last_edit.at.localeCompare(a.last_edit.at));
  const shownGroups = new Set(rows.map(groupKey));

  return (
    <>
      {sp.ok && <div className="alert ok">{OK[sp.ok] ?? "Berhasil."}{sp.msg ? ` ${sp.msg}` : ""}{sp.warn ? ` Peringatan harga: ${sp.warn}` : ""}</div>}
      {sp.error && (
        <div className="alert error">
          {ERR[sp.error] ?? sp.error}
          {sp.msg ? <div className="small-text">{sp.msg}</div> : null}
        </div>
      )}

      <p style={{ display: "flex", gap: 8 }}>
        <Link className="btn ghost" href="/branding/kanban">Kanban</Link>
      </p>

      {canManage && (
        <CollapsibleSection
          title={<><Plus size={18} /> Transaksi branding baru</>}
          defaultOpen={Boolean(sp.error) || sp.baru === "1"}
          variant="cta"
        >
          <form action={createBooking}>
            <div style={{ marginBottom: 12 }}>
              <label>Pilih bus dan atur penempatan setiap bus (Nomor Referensi mengikuti company, brand, dan periode)</label>
              <BusPicker buses={buses ?? []} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
              <div>
                <label htmlFor="brand_name">Nama brand</label>
                <input id="brand_name" name="brand_name" required />
              </div>
              <div>
                <label htmlFor="company_name">Nama PT</label>
                <input id="company_name" name="company_name" />
              </div>
              <div>
                <label htmlFor="booking_date">Tanggal booking</label>
                <input id="booking_date" name="booking_date" type="date" />
              </div>
              <div>
                <label htmlFor="start_date">Tanggal mulai</label>
                <input id="start_date" name="start_date" type="date" required />
              </div>
              <div>
                <label htmlFor="end_date">Tanggal selesai</label>
                <input id="end_date" name="end_date" type="date" required />
              </div>
              <div>
                <label htmlFor="status">Status</label>
                <select id="status" name="status">
                  {BOOKING_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="notes">Keterangan</label>
                <input id="notes" name="notes" />
              </div>
            </div>
            <div style={{ marginTop: 12 }}>
              <button className="btn primary" type="submit">Simpan transaksi</button>
              <span className="muted small-text" style={{ marginLeft: 10 }}>
                Harga snapshot dihitung otomatis per bus dari pricelist aktif; konflik booking aktif diperiksa server untuk semua bus — satu bus berkonflik membatalkan seluruh pengajuan.
              </span>
            </div>
          </form>
        </CollapsibleSection>
      )}

      {sp.ref?.trim() && (
        <div className="alert ok" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <span>Menampilkan transaksi referensi <strong className="ref-mono">{sp.ref.trim()}</strong></span>
          <Link className="btn small ghost" href="/branding/bookings">Tampilkan semua</Link>
        </div>
      )}
      <div className="card dt-wrap" style={{ marginBottom: 12 }}>
      <form method="get" action="/branding/bookings" className="dt-toolbar">
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Cari brand, perusahaan, nopol, jalur…" style={{ flex: "1 1 260px" }} />
        <input name="lambung" defaultValue={sp.lambung ?? ""} placeholder="Cari nomor lambung…" inputMode="numeric" style={{ flex: "0 1 170px" }} aria-label="Cari nomor lambung" />
        {sp.status && <input type="hidden" name="status" value={sp.status} />}
        {hasPeriod && <><input type="hidden" name="start" value={periodStart!} /><input type="hidden" name="end" value={periodEnd!} /></>}
        {endingDays !== null && <input type="hidden" name="ending" value={String(endingDays)} />}
        <button type="submit" className="btn small">Cari</button>
        {(sp.q || sp.lambung) && <Link className="btn small ghost" href={withParams({ q: undefined, lambung: undefined })}>Reset</Link>}
      </form>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", padding: "10px 12px" }}>
        <Link className={`btn small ${!sp.status ? "" : "ghost"}`} href={withParams({ status: undefined })}>Semua</Link>
        <Link className="btn small ghost" href="/branding/history">History</Link>
        {BOOKING_STATUSES.map((s) => (
          <Link key={s} className={`btn small ${sp.status === s ? "" : "ghost"}`} href={withParams({ status: s })}>
            {s}
          </Link>
        ))}
      </div>
      {/* Ringkasan & filter aktif (Irisan 1): angka di kartu KPI harus
          bisa ditelusuri — baris ini menunjukkan persis berapa grup &
          booking yang tampil, dan filter apa yang diterapkan. */}
      <div className="small-text muted" style={{ padding: "0 12px 10px" }}>
        Menampilkan {shownGroups.size} grup · {rows.length} booking
        {(hasPeriod || endingDays !== null || sp.status) && (
          <>
            {" · "}Filter aktif:{" "}
            {hasPeriod && <span className="chip">Periode {periodStart} – {periodEnd}</span>}{" "}
            {endingDays !== null && <span className="chip">Berakhir ≤ {endingDays} hari</span>}{" "}
            {sp.status && <span className="chip">Status: {sp.status}</span>}{" "}
            <Link href="/branding/bookings">Hapus filter</Link>
          </>
        )}
      </div>
      </div>
      <BrandingTransactionTable rows={rows} buses={(buses ?? []) as BrandingBusOption[]} canManage={canManage} adjustments={adjustments} canOverride={ctx?.permissions.includes("branding.total.override") ?? false} canAddBus={ctx?.permissions.includes("branding.booking.add_bus") ?? false} canManageLetters={ctx?.permissions.includes("branding.documents.manage") ?? false} lastEdit={lastEdit} />
      <p className="muted small-text" style={{ marginTop: 10 }}>
        Setiap Nomor Referensi menampilkan seluruh bus anggotanya. Status Selesai dihitung otomatis dari tanggal akhir dalam zona waktu Asia/Jakarta.
      </p>
    </>
  );
}