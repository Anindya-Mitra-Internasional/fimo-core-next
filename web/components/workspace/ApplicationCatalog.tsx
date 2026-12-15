"use client";
import { useMemo, useState } from "react";
import { Building2, Cctv, CreditCard, Fuel, Mail, MapPin, MessageCircle, Search } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { APPLICATIONS } from "./catalog";

const fallbackIcons: Record<(typeof APPLICATIONS)[number]["icon"], LucideIcon> = {
  ticketing: CreditCard,
  gps: MapPin,
  fms: Building2,
  cctv: Cctv,
  easygo: Fuel,
  mail: Mail,
  erp: Building2,
  cekat: MessageCircle,
};

function ApplicationIcon({ app }: { app: (typeof APPLICATIONS)[number] }) {
  const Icon = fallbackIcons[app.icon];
  const [failed, setFailed] = useState(false);
  // Ikon remote tidak perlu mendapat permintaan dari browser staf.
  const iconUrl = "iconUrl" in app && app.iconUrl.startsWith("/workspace-icons/") ? app.iconUrl : undefined;
  return <span className={`app-tile-icon${iconUrl && !failed ? " has-image" : ""}`} aria-hidden="true">
    {iconUrl && !failed ? <img src={iconUrl} alt="" decoding="async" onError={() => setFailed(true)} /> : <Icon size={48} strokeWidth={1.7} />}
  </span>;
}

export default function ApplicationCatalog({ visible }: { visible: readonly (typeof APPLICATIONS)[number][] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Semua kategori");
  const categories = ["Semua kategori", ...new Set(visible.map((a) => a.category))];
  const items = useMemo(() => visible.filter((a) => [a.name, a.description, a.category].join(" ").toLowerCase().includes(query.trim().toLowerCase()) && (category === "Semua kategori" || a.category === category)), [query, category, visible]);
  return <>
    <div className="workspace-toolbar"><label className="workspace-search"><Search size={18}/><input aria-label="Cari aplikasi" placeholder="Cari aplikasi…" value={query} onChange={(e)=>setQuery(e.target.value)}/></label><select aria-label="Kategori aplikasi" value={category} onChange={(e)=>setCategory(e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select>
      {(query || category !== "Semua kategori") && <button type="button" className="btn ghost" onClick={() => { setQuery(""); setCategory("Semua kategori"); }}>Reset filter</button>}
    </div>
    <div className="workspace-grid app-tile-grid">{items.map((a)=> <a className="workspace-card app-tile" href={a.url} target="_blank" rel="noopener noreferrer" key={a.name} aria-label={`${a.name}: ${a.description} (buka di tab baru)`}>
      <ApplicationIcon app={a} /><strong>{a.name}</strong><span className="workspace-description">{a.description}</span>
    </a>)}</div>{items.length===0&&<p className="workspace-empty" role="status">Aplikasi tidak ditemukan.</p>}
  </>;
}
