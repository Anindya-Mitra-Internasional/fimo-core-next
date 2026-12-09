"use client";

// Tilt card ala Bencho (polish 1 Des 2026): kartu konten dashboard miring
// sedikit mengikuti pointer (maks ±2.5°, perspective 900px, kembali halus
// saat pointer pergi). Nonaktif di touch (pointer: coarse) dan bila
// prefers-reduced-motion. Hanya .dash-card (kartu konten) yang dimiringkan
// — kartu KPI (.kpi) TIDAK disentuh agar hover-lift + link-nya tetap
// seperti semula. Transform tidak mengubah hit-testing, jadi klik/link
// di dalam kartu tetap berfungsi.
import { useEffect } from "react";

export default function DashboardTilt() {
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const cards = Array.from(
      document.querySelectorAll<HTMLElement>(".dash-v2.velora .dash-card"),
    );
    const cleanups: (() => void)[] = [];
    for (const card of cards) {
      const onMove = (e: PointerEvent) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / Math.max(r.width, 1) - 0.5;
        const py = (e.clientY - r.top) / Math.max(r.height, 1) - 0.5;
        card.style.transform =
          `perspective(900px) rotateX(${(-py * 2.5).toFixed(2)}deg) rotateY(${(px * 2.5).toFixed(2)}deg)`;
      };
      const onLeave = () => {
        card.style.transform = "";
      };
      card.addEventListener("pointermove", onMove);
      card.addEventListener("pointerleave", onLeave);
      cleanups.push(() => {
        card.removeEventListener("pointermove", onMove);
        card.removeEventListener("pointerleave", onLeave);
      });
    }
    return () => cleanups.forEach((fn) => fn());
  }, []);
  return null;
}
