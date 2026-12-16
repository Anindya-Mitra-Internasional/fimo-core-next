import OptionalFields from "@/components/OptionalFields";
import {withRequestFeedback} from '@/lib/page-feedback';
import { Bus, Layers, CalendarClock, Columns3 } from "lucide-react";
import ActionForm from '@/components/ActionForm';
import Link from "next/link";

import { apiRequest,staffContext } from "@/lib/bus";
import {appLabels,type AppMedia} from "@/lib/app-branding";
import { groupStatus,createBooking } from "./actions";

import { BOOKING_STATUSES, effectiveStatus } from "@/lib/branding";
import { todayJakarta } from "@/lib/branding";
import BookingDialog from "./BookingDialog";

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
  konflik: "Booking tidak dapat disimpan.",
  gagal: "Operasi gagal.",
  "gagal-hapus": "Gagal menghapus (mungkin masih dirujuk data lain).",
  "history-hanya-lihat": "Transaksi selesai di History hanya dapat dilihat dan tidak bisa diubah.",
  "referensi-tidak-ditemukan": "Nomor referensi tidak ditemukan.",
  "status-tidak-valid": "Status yang dipilih tidak valid.",
};

async function BookingsPage({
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
      ref: sp.ref?.trim() || undefined,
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
  const appResponse=await apiRequest('/bookings/app-media');
  if(!appResponse.ok)throw Error("Gagal membaca booking aplikasi.");
  const media:AppMedia=await appResponse.json();
  const apps=media.bookings.filter(b=>(!sp.ref||b.reference_no===sp.ref)&&(!sp.status||b.status===sp.status)&&
    (!sp.q||[b.reference_no,b.brand_name,b.company_name,appLabels[b.package]].join(" ").toLowerCase().includes(sp.q.toLowerCase()))&&
    (!hasPeriod||(b.status!=="SELESAI"&&b.start<=periodEnd!&&b.end>=periodStart!))&&
    (sp.ref||sp.q||sp.status||b.status!=="SELESAI")&&
    (endingDays===null||(b.status!=="SELESAI"&&(Date.parse(b.end)-Date.parse(todayJakarta()))/86400000<=endingDays))&&!sp.lambung);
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

      <div className="campaign-head">
        <div className="campaign-kpis" aria-label="Hasil filter">
          <div><Layers size={21} /><b>{shownGroups.size}</b><span>Referensi</span></div>
          <div><Bus size={21} /><b>{new Set(rows.map(r => r.bus_id)).size}</b><span>Armada</span></div>
          <div><CalendarClock size={21} /><b>{rows.length}</b><span>Booking bus</span></div>
        </div>
        <div className="booking-actions">
        <Link className="btn ghost" href="/branding/kanban"><Columns3 size={16} />Kanban</Link>
        {canManage && (
          <BookingDialog key={JSON.stringify([sp.ok,sp.msg,sp.error,sp.baru])} media={media} buses={buses} initialOpen={sp.baru==="1" || !!sp.error} action={createBooking} />
        )}
      </div>

      </div>
      {sp.ref?.trim() && (
        <div className="alert ok" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <span>Menampilkan transaksi referensi <strong className="ref-mono">{sp.ref.trim()}</strong></span>
          <Link className="btn small ghost" href="/branding/bookings">Tampilkan semua</Link>
        </div>
      )}
      <div className="campaign-filters" style={{ marginBottom: 12 }}>
      <ActionForm method="get" action="/branding/bookings" className="dt-toolbar">
        <input key={"q:" + (sp.q ?? "")} type="search" aria-label="Cari brand, perusahaan, nopol atau jalur" name="q" defaultValue={sp.q ?? ""} placeholder="Cari brand, perusahaan, nopol, jalur…" style={{ flex: "1 1 260px" }} />
        {sp.ref && <input type="hidden" name="ref" value={sp.ref} />}
        {sp.status && <input type="hidden" name="status" value={sp.status} />}
        {hasPeriod && <><input type="hidden" name="start" value={periodStart!} /><input type="hidden" name="end" value={periodEnd!} /></>}
        {endingDays !== null && <input type="hidden" name="ending" value={String(endingDays)} />}
        <button type="submit" className="btn small">Cari</button>
        {(sp.q || sp.lambung) && <Link className="btn small ghost" href={withParams({ q: undefined, lambung: undefined })}>Reset</Link>}
        <OptionalFields className="campaign-extra" title="Nomor lambung" key={sp.lambung ?? ""} initiallyOpen={!!sp.lambung}>
        <input key={"lambung:" + (sp.lambung ?? "")} name="lambung" defaultValue={sp.lambung ?? ""} placeholder="Cari nomor lambung…" inputMode="numeric" style={{ flex: "0 1 170px" }} aria-label="Cari nomor lambung" />
        </OptionalFields>
      </ActionForm>
      <div className="campaign-states">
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
      <div className="small-text muted filter-caption">
        {apps.length > 0 && `${apps.length} iklan aplikasi`}
        {(hasPeriod || endingDays !== null || sp.status) && (
          <>
             Filter aktif:{" "}
            {hasPeriod && <span className="chip">Periode {periodStart} – {periodEnd}</span>}{" "}
            {endingDays !== null && <span className="chip">Berakhir ≤ {endingDays} hari</span>}{" "}
            {sp.status && <span className="chip">Status: {sp.status}</span>}{" "}
            <Link href="/branding/bookings">Hapus filter</Link>
          </>
        )}
      </div>
      </div>
      {apps.length>0&&<section className="card"><h3>Penayangan aplikasi</h3><div className="table-wrap"><table className="mtable">
        <thead><tr><th>Referensi</th><th>Materi</th><th>Paket</th><th>Periode</th><th>Status</th></tr></thead>
        <tbody>{apps.map(b=><tr key={b.id}><td className="m-main">{b.reference_no}</td><td data-label="Materi"><span>{b.brand_name}{b.company_name && <small> · {b.company_name}</small>}</span></td>
          <td data-label="Paket">{appLabels[b.package]}</td><td data-label="Periode">{b.start} – {b.end}</td><td data-label="Status">{canManage&&b.status!=="SELESAI"?<ActionForm action={groupStatus.bind(null,b.group_id)}>
            <select aria-label="Status referensi" name="status" defaultValue={b.status}>{BOOKING_STATUSES.map(s=><option key={s}>{s}</option>)}</select>
            <button className="btn small">Ubah status referensi</button></ActionForm>:b.status}</td></tr>)}</tbody>
      </table></div></section>}
      <BrandingTransactionTable rows={rows} buses={(buses ?? []) as BrandingBusOption[]} canManage={canManage} adjustments={adjustments} canOverride={ctx?.permissions.includes("branding.total.override") ?? false} canAddBus={ctx?.permissions.includes("branding.booking.add_bus") ?? false} canManageLetters={ctx?.permissions.includes("branding.documents.manage") ?? false} lastEdit={lastEdit} />
      <p className="muted small-text" style={{ marginTop: 10 }}>
        Setiap Nomor Referensi menampilkan seluruh bus anggotanya. Status Selesai dihitung otomatis dari tanggal akhir dalam zona waktu Asia/Jakarta.
      </p>
    </>
  );
}
export default withRequestFeedback(BookingsPage);
