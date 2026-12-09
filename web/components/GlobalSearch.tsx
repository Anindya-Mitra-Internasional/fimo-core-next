"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface Hit {
  title: string;
  subtitle?: string;
  href: string;
}
interface Group {
  key: string;
  label: string;
  hits: Hit[];
}

// Pencarian header memakai izin dan data dari modul Bus.
export default function GlobalSearch({global=false}:{global?:boolean}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [groups, setGroups] = useState<Group[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pending = useRef<AbortController | null>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      if (timer.current) clearTimeout(timer.current);
      pending.current?.abort();
    };
  }, []);

  const onChange = (value: string) => {
    setQ(value);
    if (timer.current) clearTimeout(timer.current);
    pending.current?.abort();
    const needle = value.trim();
    if (needle.length < 2) {
      setGroups([]);
      setOpen(false);
      return;
    }
    const request = new AbortController();
    pending.current = request;
    setLoading(true);
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/${global?'search':'buses'}?q=${encodeURIComponent(needle)}`, { signal: request.signal });
        const json = await res.json();
        if (!res.ok) throw new Error("Pencarian gagal");
        if (request.signal.aborted) return;
        setGroups(global ? json.groups : [{ key: "bus", label: "Bus", hits: json.slice(0, 8).map((bus: { no_polisi: string; route: string | null }) =>
          ({ title: bus.no_polisi, subtitle: bus.route ?? "", href: "/branding/buses?q=" + encodeURIComponent(bus.no_polisi) })) }]);
        setOpen(true);
      } catch {
        if (request.signal.aborted) return;
        setGroups([]);
        setOpen(true);
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    }, 250);
  };

  const go = (href: string) => {
    if (timer.current) clearTimeout(timer.current);
    pending.current?.abort();
    setOpen(false);
    setQ("");
    router.push(href);
  };

  const total = groups.reduce((n, g) => n + g.hits.length, 0);

  return (
    <div className="global-search" ref={boxRef}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim().length >= 2) go(`${global?'/search':'/branding/buses'}?q=${encodeURIComponent(q.trim())}`);
        }}
      >
        <input
          name="q"
          value={q}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => {
            if (groups.length) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder="Cari nopol, brand, klaim…"
          aria-label="Pencarian global"
          autoComplete="off"
        />
      </form>
      {open && q.trim().length >= 2 && (
        <div className="gs-dropdown">
          {loading && <div className="gs-empty">Mencari…</div>}
          {!loading && total === 0 && (
            <div className="gs-empty">Tidak ada saran untuk “{q.trim()}”. Tekan Enter untuk pencarian penuh.</div>
          )}
          {!loading &&
            groups.map((g) => (
              <div key={g.key} className="gs-group">
                <div className="gs-group-label">{g.label}</div>
                {g.hits.slice(0, 5).map((h, i) => (
                  <button key={i} type="button" className="gs-hit" onClick={() => go(h.href)}>
                    <span className="gs-hit-title">{h.title}</span>
                    {h.subtitle && <span className="gs-hit-sub">{h.subtitle}</span>}
                  </button>
                ))}
              </div>
            ))}
          {!loading && total > 0 && (
            <button
              type="button"
              className="gs-all"
              onClick={() => go(`${global?'/search':'/branding/buses'}?q=${encodeURIComponent(q.trim())}`)}
            >
              Lihat semua hasil untuk “{q.trim()}” →
            </button>
          )}
        </div>
      )}
    </div>
  );
}
