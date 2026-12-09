"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// Indikator pindah halaman: bilah tipis di tepi atas yang bergerak selama
// server menyiapkan halaman tujuan. Tanpa ini, klik menu terasa "diam"
// karena halaman (app) sengaja tanpa loading.tsx (lihat AGENTS/catatan
// regresi guard 15 Nov 2026) — pengguna tidak dapat umpan balik apa pun
// selama 2–3 detik TTFB. Murni sisi klien, tidak mengubah streaming.
export default function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [active, setActive] = useState(false);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setActive(false);
  }, [pathname, search]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest("a");
      if (!a) return;
      const href = a.getAttribute("href");
      if (!href || !href.startsWith("/") || a.target === "_blank" || a.hasAttribute("download")) return;
      if (href.split(/[?#]/)[0] === window.location.pathname) return;
      setActive(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (!active) return null;
  return (
    <div className="nav-progress" aria-hidden="true">
      <div className="nav-progress-bar" />
    </div>
  );
}
