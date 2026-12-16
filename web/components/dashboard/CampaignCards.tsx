"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BusFront, ChevronsRight, X } from "lucide-react";
import { effectiveStatus, formatRupiah, todayJakarta } from "@/lib/branding";
import { BrandingStatusBadge } from "@/components/datatable/StatusBadge";
import type { BrandingTransactionRow } from "./BrandingTransactionTable";

interface Campaign {
  key: string;
  first: BrandingTransactionRow;
  members: BrandingTransactionRow[];
  placements: string[];
  attributes: Set<string>;
  status: string;
  total: string;
  totalBuses: number;
}

const dateLabel = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
const date = (value: string) => dateLabel.format(new Date(value));
const day = (value: string) => Date.parse(value) / 86_400_000;

// Proporsi hari kalender, terpisah dari status operasional dan durasi tagihan.
function Period({ group, today }: { group: Campaign; today: number }) {
  if (group.attributes.size > 1) return <span className="campaign-progress">Atribut referensi berbeda. Periksa rincian per bus.</span>;
  const start = day(group.first.start_date);
  const end = day(group.first.end_date);
  const duration = end - start + 1;
  const days = Math.min(duration, Math.max(0, today - start + 1));
  const percent = Math.round(100 * days / duration);
  return <span className="campaign-progress">
    <span className="campaign-ring">
      <svg width="60" height="60" viewBox="0 0 60 60" aria-hidden>
        <circle cx="30" cy="30" r="26" />
        <circle cx="30" cy="30" r="26" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - percent} />
      </svg>
      <strong>{percent}%</strong>
    </span>
    <span className="campaign-period">
      <strong>{days === 0 ? `Mulai dalam ${start - today} hari` : days === duration ? "Akhir periode" : `Hari ke-${days} dari ${duration}`}</strong>
      <span className="campaign-track" aria-hidden><span style={{ width: percent + "%" }} /></span>
      <span>{date(group.first.start_date)} – {date(group.first.end_date)}</span>
    </span>
  </span>;
}

function Summary({ group, today }: { group: Campaign; today: number }) {
  const { first, status } = group;
  const initials = first.brand_name.trim().split(/\s+/).slice(0, 2).map(s => s[0]).join("").toUpperCase();
  return <>
    <span className="campaign-meta">
      <span className="campaign-monogram" aria-hidden>{initials}</span>
      <span className="campaign-owner"><strong>{first.company_name || first.brand_name}</strong><span>{first.reference_no || "Tanpa referensi"}</span></span>
      <BrandingStatusBadge status={status} />
    </span>
    <span className="campaign-title">{first.brand_name}</span>
    <Period group={group} today={today} />
    <span className="campaign-footer">
      <BusFront size={16} aria-hidden /> {group.totalBuses} bus
      <span>{group.placements.join(" · ")}</span><ArrowUpRight size={17} aria-hidden />
    </span>
  </>;
}

export default function CampaignCards({ groups, onManage, history }: {
  groups: Campaign[];
  onManage: (key: string) => void;
  history: boolean;
}) {
  const [selected, setSelected] = useState<string>();
  const [limit, setLimit] = useState(12);
  const dialog = useRef<HTMLDialogElement>(null);
  const current = groups.find(g => g.key === selected);
  const showDetails = !!current;
  const today = day(todayJakarta());
  useEffect(() => {
    if (showDetails) dialog.current?.showModal();
    else dialog.current?.close();
  }, [showDetails]);
  return <>
    <div className="campaign-grid">
      {groups.slice(0, limit).map(group =>
        <button className="campaign-card" type="button" aria-haspopup="dialog" key={group.key} onClick={() => setSelected(group.key)}>
          <Summary group={group} today={today} />
        </button>)}
    </div>
    {limit < groups.length && <button type="button" className="btn ghost more-campaigns" onClick={() => setLimit(n => n + 12)}>
      Tampilkan lagi ({groups.length - limit} tersisa)
    </button>}
    <dialog className="campaign-dialog" ref={dialog} aria-labelledby="campaign-heading"
      onClose={() => setSelected(undefined)} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      {current && <div className="campaign-content">
        <header><h2 id="campaign-heading">Detail branding</h2>
          <button aria-label="Tutup detail" type="button" onClick={() => dialog.current?.close()}><X size={20} /></button>
        </header>
        <div className="campaign-scroll">
          <div className="campaign-summary"><Summary group={current} today={today} /></div>
          <dl>
            <dt>Total termasuk PPN</dt><dd>{formatRupiah(current.total)}</dd>
            {current.first.adjustment && <><dt>Sebelum nego</dt><dd>{formatRupiah(current.first.original_total)}</dd></>}
          </dl>
          <h3>Armada pada transaksi</h3>
          {current.members.map(row => <div key={row.id} className="campaign-member">
            <BusFront size={20} aria-hidden />
            <div><strong>{row.bus_no_polisi_snapshot ?? (row.bus_snapshot_at ? null : row.branding_buses?.no_polisi) ?? "Nopol tidak tersedia"}</strong>
              <span>{row.bus_type_snapshot || "Tipe belum tercatat"}</span>
              {current.attributes.size > 1 && <span>{row.brand_name} · {date(row.start_date)} – {date(row.end_date)}</span>}
            </div>
            <BrandingStatusBadge status={effectiveStatus(row.status, row.end_date)} />
          </div>)}
        </div>
        <footer><button type="button" className="btn" onClick={() => { dialog.current?.close(); onManage(current.key); }}>
          {history ? "Lihat riwayat di tabel" : "Buka transaksi di tabel"}<ChevronsRight size={18} />
        </button></footer>
      </div>}
    </dialog>
  </>;
}
