"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/**
 * Kartu yang bisa dilipat: isi disembunyikan secara bawaan dan dibuka
 * dengan animasi tinggi halus (grid-template-rows 0fr→1fr). Isi tetap
 * ter-mount saat tertutup agar state form di dalamnya tidak hilang.
 * Dipakai untuk form besar yang mengganggu guliran halaman (permintaan
 * Bos 24 Nov 2026: form Transaksi Branding Baru).
 * Varian "cta": header jadi tombol hijau FIMO yang jelas bisa diklik
 * (permintaan Bos 25 Nov 2026, khusus form Transaksi Branding Baru);
 * varian default tidak berubah.
 */
export default function CollapsibleSection({
  title,
  defaultOpen = false,
  variant = "default",
  children,
}: {
  title: ReactNode;
  defaultOpen?: boolean;
  variant?: "default" | "cta";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const isCta = variant === "cta";
  return (
    <div className={`card${isCta ? " collapse-cta" : ""}`} style={{ marginBottom: 16 }}>
      <button type="button" className={`collapse-head${isCta ? " collapse-head-cta" : ""}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="section-title" style={{ margin: 0, display: "inline-flex", alignItems: "center", gap: 8 }}>
          {title}
        </span>
        <ChevronDown size={18} className={`collapse-chevron${open ? " is-open" : ""}`} />
      </button>
      <div className={`collapse-body${open ? " is-open" : ""}`}>
        <div className="collapse-inner">{children}</div>
      </div>
    </div>
  );
}
