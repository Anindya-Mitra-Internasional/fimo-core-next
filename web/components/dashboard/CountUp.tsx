"use client";

// Rolling counter ala Bencho (1 Des 2026): angka KPI menghitung naik
// saat halaman dibuka dengan tiap digit bergulir seperti odometer
// (digit berganti 0→…→target, cascade kiri-ke-kanan ±70 ms/digit,
// durasi ±650 ms/digit, ease-out cubic). Nilai AKHIR sama persis dengan
// formatCount(end) — teks akhir tidak berubah, jadi E2E yang membaca
// teks akhir tetap cocok. Selama animasi, tiap span digit hanya memuat
// SATU digit, jadi innerText selalu berupa angka yang valid. Hormati
// prefers-reduced-motion: tanpa animasi, langsung nilai akhir.
import { useEffect, useRef, useState } from "react";

export type CountFormat = "int" | "pct" | "rp" | "rpCompact";

function compact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`;
  if (abs >= 1e6) return `${(n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  if (abs >= 1e3) return `${(n / 1e3).toLocaleString("id-ID", { maximumFractionDigits: 1 })} rb`;
  return `${Math.round(n)}`;
}

export function formatCount(n: number, format: CountFormat): string {
  if (format === "pct") return `${Math.round(n)}%`;
  if (format === "rp") return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
  if (format === "rpCompact") return `Rp ${compact(n)}`;
  return Math.round(n).toLocaleString("id-ID");
}

export default function CountUp({ end, format = "int" }: { end: number; format?: CountFormat }) {
  const ref = useRef<HTMLSpanElement>(null);
  const finalText = formatCount(end, format);
  // digits === null: render statis (awal / reduced-motion / end 0).
  const [digits, setDigits] = useState<string[] | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || end === 0) {
      el.textContent = finalText;
      setDigits(null);
      return;
    }
    const targets = finalText.split("").filter((c) => /\d/.test(c));
    const n = targets.length;
    if (n === 0) {
      el.textContent = finalText;
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const next: string[] = [];
      let done = true;
      for (let i = 0; i < n; i++) {
        const delay = i * 70;
        const dur = 650;
        const p = Math.min(Math.max((now - start - delay) / dur, 0), 1);
        const eased = 1 - Math.pow(1 - p, 3);
        if (p < 1) done = false;
        const t = Number(targets[i]);
        // Bergulir satu putaran penuh (0..9) lalu mendarat tepat di target.
        const shown = p >= 1 ? t : Math.floor((eased * (10 + t)) % 10);
        next.push(String(shown));
      }
      setDigits(next);
      if (!done) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [end, format, finalText]);

  if (digits === null) return <span ref={ref}>{formatCount(0, format)}</span>;

  // Kerangka teks akhir: karakter non-digit statis, digit bergulir.
  // Setelah animasi selesai, gabungan span = finalText persis.
  let di = 0;
  return (
    <span ref={ref} aria-label={finalText}>
      {finalText.split("").map((c, i) =>
        /\d/.test(c) ? (
          <span key={i} className="roll-digit">
            {digits[di++] ?? c}
          </span>
        ) : (
          <span key={i}>{c}</span>
        ),
      )}
    </span>
  );
}
