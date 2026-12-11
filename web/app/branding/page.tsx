import {withRequestFeedback} from '@/lib/page-feedback';
import { Bus, CalendarRange, CircleAlert, Gauge, Tags, Wallet } from "lucide-react";
import Link from "next/link";
import { staffContext, apiRequest } from "@/lib/bus";
import { DOC_LABELS, DOC_TYPES, effectiveStatus, formatRupiah, PLACEMENTS, todayJakarta } from "@/lib/branding";
import { BarChart, BRANDING_STATUS_COLORS, DashCard, KpiCard } from "@/components/dashboard/Dash";
import BrandingInsights, { type BrandingBusInfo } from "@/components/dashboard/BrandingInsights";
import BrandingPeriodFilter from "@/components/dashboard/BrandingPeriodFilter";
const METRIC_TONES = {armada:"green",bookingAktif:"blue",okupansi:"amber",revenueBranding:"violet",penempatan:"teal"};
interface Reminder {referenceNo:string;clientName:string;buses:number;days:number;endDate:string}
interface Month {month:string;revenue:string}
interface Bk {
  id: string; bus_id: string; transaction_id: string | null; reference_no: string | null; brand_name: string; company_name: string | null;
  placement: string; start_date: string; end_date: string; status: string;

}
interface BusRow { id: string; no_polisi: string; hull_no: string | null; route: string | null }

const BOOKING_STAGE_LABELS: Record<string, string> = {
  BOOKING: "Booking", PROSES: "Proses", BERJALAN: "Berjalan", SELESAI: "Selesai", BERAGAM: "Beragam",
};
const fmtDateId = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const fmtCompact = (n: number) =>
  n >= 1_000_000_000
    ? `Rp ${(n / 1_000_000_000).toFixed(1).replace(".", ",")} M`
    : n >= 1_000_000
      ? `Rp ${Math.round(n / 1_000_000)} jt`
      : formatRupiah(String(n));

async function BrandingOverview({ searchParams }: { searchParams: Promise<{ start?: string; end?: string }> }) {
  const ctx = await staffContext();
  const canViewDocs = ctx.permissions.includes("branding.documents.view");
  const today = todayJakarta();
  const businessToday = today;
  const currentYear = Number(today.slice(0, 4));
  const requested = await searchParams;
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const isValidDate = (value: string | undefined) => {
    if (!value || !datePattern.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  const requestedStart = isValidDate(requested.start) ? requested.start! : `${currentYear}-01-01`;
  const requestedEnd = isValidDate(requested.end) ? requested.end! : `${currentYear}-12-31`;
  const periodStart = requestedStart <= requestedEnd ? requestedStart : `${currentYear}-01-01`;
  const periodEnd = requestedStart <= requestedEnd ? requestedEnd : `${currentYear}-12-31`;
  const selectedYear = Number(periodStart.slice(0, 4));
  const selectedMonth = Number(periodStart.slice(5, 7));
  const periodLabel = `${new Date(`${periodStart}T00:00:00Z`).toLocaleDateString("id-ID", { day: "numeric", month: "long", timeZone: "UTC" })} – ${new Date(`${periodEnd}T00:00:00Z`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`;
  const response=await apiRequest("/branding/overview?"+new URLSearchParams({start:periodStart,end:periodEnd}));
  if(!response.ok) throw new Error("Gagal memuat overview branding.");
  const data=await response.json();
  const busRows:BusRow[]=data.buses, rows:Bk[]=data.bookings;
  const monthly=new Map<string,string>(data.trend.map((m:Month)=>[m.month,m.revenue]));
  const eff=(b:Bk)=>effectiveStatus(b.status,b.end_date);
  const periodBookings=rows.filter(b=>eff(b)!=="SELESAI" && b.start_date<=periodEnd && b.end_date>=periodStart);
  const busyBusIds = new Set(periodBookings.map((b) => b.bus_id));
  const availableBuses = busRows.filter((b) => !busyBusIds.has(b.id));
  const totalBus = busRows.length;
  const occupancy = totalBus ? Math.round((busyBusIds.size / totalBus) * 100) : 0;
  // Revenue periode kanonik (Irisan 1): alokasi monthlyRevenue per bulan
  // kalender (sebelum PPN) — metode yang sama dengan Rekap Pendapatan.
  // Sebelumnya memakai prorata harian; angka bisa berubah sedikit di
  // tepi bulan — dicatat di CHANGELOG 2.9.0.
  const revenuePeriod = String(data.total);

  const trendKeys: string[] = [];
  const firstMonth = new Date(`${periodStart.slice(0, 7)}-01T00:00:00Z`);
  const lastMonth = new Date(`${periodEnd.slice(0, 7)}-01T00:00:00Z`);
  for (let d = new Date(firstMonth); d <= lastMonth; d.setUTCMonth(d.getUTCMonth() + 1)) {
    trendKeys.push(d.toISOString().slice(0, 7));
  }
  const trendVals = trendKeys.map((k) => Number(monthly.get(k) ?? 0));
  const trendLabels = trendKeys.map((k) =>
    new Date(k + "-01T00:00:00Z").toLocaleDateString("id-ID", { month: "short", timeZone: "UTC" }),
  );

  const byPlacement = Object.keys(PLACEMENTS).map((p) => ({
    label: PLACEMENTS[p as keyof typeof PLACEMENTS],
    n: periodBookings.filter((b) => b.placement === p).length,
  }));

  const reminders:Reminder[]=data.reminders;
  const expiring7=reminders.filter(r=>r.days<=7), expiring30=reminders.filter(r=>r.days>7);
  const todayLabel=new Date().toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jakarta"});
  const bookingByBus = new Map<string, BrandingBusInfo["bookings"]>();
  for (const booking of rows) {
    const busId = booking.bus_id;
    if (!busId) continue;
    bookingByBus.set(busId, [...(bookingByBus.get(busId) ?? []), {
      id: booking.id,
      reference_no: booking.reference_no,
      brand_name: booking.brand_name,
      company_name: booking.company_name,
      start_date: booking.start_date,
      end_date: booking.end_date,
      status: booking.status,
    }]);
  }
  const insightBuses: BrandingBusInfo[] = busRows.map((bus) => ({
    ...bus,
    bookings: bookingByBus.get(bus.id) ?? [],
  }));

  // Grup booking pada periode terpilih (Irisan 2): kunci grup SAMA dengan
  // tabel transaksi (transaction_id || reference_no || id booking) agar
  // baris kartu ini terhubung ke /branding/bookings?ref=... Satu grup
  // mencakup banyak bus — angka kartu = jumlah grup, angka di baris =
  // jumlah bus grup itu. Urut: grup terbesar dulu.
  const groupMap = new Map<string, {
    key: string; brand: string; company: string | null; referenceNo: string | null;
    busIds: Set<string>; start: string; end: string; statuses: Set<string>;
  }>();
  for (const b of periodBookings) {
    const key = b.transaction_id || b.reference_no || `TANPA-REFERENSI-${b.id}`;
    const g = groupMap.get(key);
    if (g) {
      g.busIds.add(b.bus_id);
      if (b.start_date < g.start) g.start = b.start_date;
      if (b.end_date > g.end) g.end = b.end_date;
      g.statuses.add(eff(b));
    } else {
      groupMap.set(key, {
        key, brand: b.brand_name, company: b.company_name, referenceNo: b.reference_no,
        busIds: new Set([b.bus_id]), start: b.start_date, end: b.end_date,
        statuses: new Set([eff(b)]),
      });
    }
  }
  const bookingGroups = [...groupMap.values()].map((g) => ({
    ...g,
    busCount: g.busIds.size,
    status: [...g.statuses].every((s) => s === "SELESAI")
      ? "SELESAI"
      : g.statuses.size === 1 ? [...g.statuses][0] : "BERAGAM",
  })).sort((a, b) => b.busCount - a.busCount || a.start.localeCompare(b.start));

  // Dokumen yang perlu diselesaikan (Irisan 2): record administrasi yang
  // slot dokumennya (8 jenis DOC_TYPES, sama dengan halaman Dokumen)
  // masih ada yang kosong. Urut: paling banyak kekurangannya dulu.
  const filledByRecord = new Map<string, Set<string>>();
  for (const d of (data.docs) as { record_id: string; doc_type: string }[]) {
    const set = filledByRecord.get(d.record_id) ?? new Set<string>();
    set.add(d.doc_type);
    filledByRecord.set(d.record_id, set);
  }
  const docGaps = ((data.records) as { id: string; brand_name: string; company_name: string | null }[])
    .map((r) => {
      const filled = filledByRecord.get(r.id) ?? new Set<string>();
      return { ...r, filled: filled.size, missing: DOC_TYPES.filter((t) => !filled.has(t)) };
    })
    .filter((r) => r.missing.length > 0)
    .sort((a, b) => b.missing.length - a.missing.length || a.brand_name.localeCompare(b.brand_name, "id-ID"));

  return (
    <div className="branding-overview dash-v2">
      <div className="page-head">
        <div><h1>Overview</h1><p className="subtitle">Branding TransJogja — operasi armada dan penyewaan ruang iklan dari data aktual.</p></div>
        <div className="muted small-text">{todayLabel}</div>
      </div>

      <BrandingPeriodFilter start={periodStart} end={periodEnd} currentYear={currentYear} />

      <section className="overview-kpis" aria-label="KPI periode terpilih">
        <KpiCard label="Total Armada" icon={Bus} tone={METRIC_TONES.armada} num={totalBus} note={`${availableBuses.length} tersedia pada periode ini`} href="/branding/rekap-bus" />
        <KpiCard label="Booking Aktif" icon={CalendarRange} tone={METRIC_TONES.bookingAktif} num={periodBookings.length} note={`${busyBusIds.size} armada digunakan pada periode ini`} href={`/branding/bookings?start=${periodStart}&end=${periodEnd}`} />
        <KpiCard label="Okupansi Armada" icon={Gauge} tone={METRIC_TONES.okupansi} num={occupancy} numFormat="pct" note={`${busyBusIds.size} dari ${totalBus} bus terbranding`} href="/branding/rekap-bus" />
        <KpiCard label="Revenue Periode" icon={Wallet} tone={METRIC_TONES.revenueBranding} value={new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",notation:"compact",maximumFractionDigits:1}).format(BigInt(revenuePeriod.split(".")[0]))} note={periodLabel} spark={trendVals} href={`/branding/pendapatan?myear=${selectedYear}`} />
        <KpiCard label="Penempatan Aktif" icon={Tags} tone={METRIC_TONES.penempatan} num={byPlacement.filter((item) => item.n > 0).length} note={byPlacement.filter((item) => item.n > 0).map((item) => `${item.label}: ${item.n}`).join(" · ") || "Tidak ada penempatan pada periode ini"} href={`/branding/bookings?start=${periodStart}&end=${periodEnd}`} />
      </section>

      {/* Antrean tindakan dulu — di HP baris ini tampil SEBELUM grafik. */}
      <div className="dash-grid">
        <DashCard span={4} title="Ketersediaan Armada" sub={`Berdasarkan booking yang beririsan dengan ${periodLabel}`} action={<Link href="/branding/buses" className="small-text" style={{ whiteSpace: "nowrap" }}>Lihat Data Bus</Link>}>
          <div className="availability-summary"><div><strong>{availableBuses.length}</strong><span>Tersedia</span></div><div><strong>{busyBusIds.size}</strong><span>Terbranding</span></div><div><strong>{totalBus}</strong><span>Total armada</span></div></div>
          {availableBuses.length === 0 ? <p className="kpi-note">Tidak ada bus tersedia pada periode ini.</p> : <div className="table-scroll"><table><thead><tr><th>No Polisi</th><th>Lambung</th><th>Koridor</th></tr></thead><tbody>{availableBuses.slice(0, 6).map((bus) => <tr key={bus.id}><td>{bus.no_polisi}</td><td>{bus.hull_no ?? "-"}</td><td>{bus.route ?? "-"}</td></tr>)}</tbody></table></div>}
          {availableBuses.length > 6 && <p className="kpi-note">+{availableBuses.length - 6} bus lainnya — lihat Data Bus.</p>}
        </DashCard>
        <DashCard span={8} title="Grup Booking" sub={`${bookingGroups.length} grup transaksi pada ${periodLabel} — satu grup mencakup banyak bus`} action={<Link href={`/branding/bookings?start=${periodStart}&end=${periodEnd}`} className="small-text">Lihat semua grup</Link>}>
          {bookingGroups.length === 0 ? (
            <p className="kpi-note">Tidak ada grup booking pada periode ini.</p>
          ) : (
            <div className="bento-list">
              {bookingGroups.slice(0, 6).map((g) => (
                <Link key={g.key} className="bento-row" href={g.referenceNo ? `/branding/bookings?ref=${encodeURIComponent(g.referenceNo)}` : "/branding/bookings"}>
                  <i className="bento-dot" style={{ background: BRANDING_STATUS_COLORS[g.status] ?? "#64748b" }} />
                  <span className="bento-main"><b>{g.brand} — {g.company ?? "Perusahaan tidak tercatat"}</b><span>{fmtDateId(g.start)} s.d. {fmtDateId(g.end)} · {BOOKING_STAGE_LABELS[g.status] ?? g.status}</span></span>
                  <b className="bento-num">{g.busCount} bus</b>
                </Link>
              ))}
            </div>
          )}
          {bookingGroups.length > 6 && <p className="kpi-note">+{bookingGroups.length - 6} grup lainnya — lihat di Branding.</p>}
        </DashCard>
      </div>

      <div className="dash-grid">
        <DashCard span={4} title="Peringatan Kontrak" sub="Kontrak yang segera berakhir atau baru kedaluwarsa" action={<Link href="/branding/bookings?ending=30" className="small-text" style={{ whiteSpace: "nowrap" }}>Berakhir ≤ 30 hari</Link>}>
        <h4 style={{ margin: "0 0 8px", display: "flex", alignItems: "center", gap: 7, fontSize: 13.5 }}>
          <CircleAlert size={15} /> Perlu tindak lanjut
        </h4>
        {[
          { title: "Berakhir ≤ 7 hari", items: expiring7 },
          { title: "Berakhir ≤ 30 hari", items: expiring30 },
        ].map((bucket) =>
          bucket.items.length === 0 ? (
            <p key={bucket.title} className="muted small-text">{bucket.title}: tidak ada.</p>
          ) : (
            <div key={bucket.title} style={{ marginBottom: 10 }}>
              <div className="small-text" style={{ fontWeight: 700, marginBottom: 4 }}>{bucket.title} ({bucket.items.length})</div>
              {bucket.items.map((group) => (
                <div key={`${group.referenceNo}:${group.endDate}`} className="small-text">
                  <Link href={`/branding/bookings?ref=${encodeURIComponent(group.referenceNo)}&end=${encodeURIComponent(group.endDate)}`}>{group.clientName} — {group.buses} armada · {group.referenceNo}</Link> — berakhir {group.endDate} ({group.days} hari)
                </div>
              ))}
            </div>
          ),
        )}
        </DashCard>
        <DashCard span={8} title="Dokumen Perlu Diselesaikan" sub="Record administrasi dengan slot dokumen yang masih kosong" action={<Link href="/branding/documents" className="small-text">Lihat dokumen</Link>}>
          {!canViewDocs ? (
            <p className="kpi-note">Butuh izin Dokumen untuk melihat kelengkapan administrasi.</p>
          ) : docGaps.length === 0 ? (
            <p className="kpi-note">Semua record administrasi sudah lengkap (8/8 dokumen).</p>
          ) : (
            <div className="bento-list">
              {docGaps.slice(0, 6).map((r) => (
                <Link key={r.id} className="bento-row" href="/branding/documents">
                  <i className="bento-dot" style={{ background: r.missing.length >= 4 ? "#dc2626" : "#d97706" }} />
                  <span className="bento-main"><b>{r.brand_name} — {r.company_name ?? "Perusahaan tidak tercatat"}</b><span>Kurang: {r.missing.slice(0, 3).map((t) => DOC_LABELS[t]).join(", ")}{r.missing.length > 3 ? ` +${r.missing.length - 3} lagi` : ""}</span></span>
                  <b className="bento-num">{r.filled}/8</b>
                </Link>
              ))}
            </div>
          )}
          {canViewDocs && docGaps.length > 6 && <p className="kpi-note">+{docGaps.length - 6} record lainnya — lihat di Dokumen.</p>}
        </DashCard>
      </div>

      <div className="dash-grid">
        <DashCard span={8} title="Tren Revenue" sub="Alokasi pendapatan per bulan dari snapshot harga booking (sebelum PPN)">
          <div className="revenue-chart"><BarChart labels={trendLabels} formatTick={(n) => fmtCompact(n).replace("Rp ", "")} series={[{ name: "Revenue", color: "#177245", values: trendVals, displays: trendVals.map((value) => (value ? fmtCompact(value) : "")) }]} /></div>
          <div className="revenue-total"><span>Estimasi pendapatan {periodLabel}</span><strong>{formatRupiah(revenuePeriod)}</strong></div>
        </DashCard>
        <div className="span-4">
          <BrandingInsights section="company" buses={insightBuses} periodStart={periodStart} periodEnd={periodEnd} initialMonth={selectedMonth} initialYear={selectedYear} loadError={false} />
        </div>
      </div>

      <div className="dash-grid">
        <div className="span-6">
          <BrandingInsights section="corridor" buses={insightBuses} periodStart={periodStart} periodEnd={periodEnd} initialMonth={selectedMonth} initialYear={selectedYear} today={businessToday} loadError={false} />
        </div>
        <div className="span-6">
          <BrandingInsights section="monitoring" buses={insightBuses} periodStart={periodStart} periodEnd={periodEnd} initialMonth={selectedMonth} initialYear={selectedYear} today={businessToday} loadError={false} />
        </div>
      </div>

      <div className="dash-grid">
        <BrandingInsights section="calendar" buses={insightBuses} periodStart={periodStart} periodEnd={periodEnd} initialMonth={selectedMonth} initialYear={selectedYear} loadError={false} />
      </div>
    </div>
  );
}

export default withRequestFeedback(BrandingOverview);
