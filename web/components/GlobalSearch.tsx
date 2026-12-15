"use client";
import { Search } from "lucide-react";
import {canNavigate} from "@/lib/feedback-router";
import {clientFetch} from '@/lib/client-request';
import ActionForm from '@/components/ActionForm';


import { useEffect, useRef, useState } from "react";
import {useFeedbackRouter as useRouter} from "@/lib/feedback-router";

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
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pending = useRef<AbortController | null>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" &&
          !document.querySelector('dialog[open], [aria-modal="true"]') && !document.body.classList.contains('nav-open')) {
        event.preventDefault();
        const input = boxRef.current?.querySelector("input");
        input?.focus();
        input?.select();
      }
    };
    document.addEventListener("keydown", shortcut);
    document.addEventListener("mousedown", onDoc);
    return () => {
      document.removeEventListener("keydown", shortcut);
      document.removeEventListener("mousedown", onDoc);
      if (timer.current) clearTimeout(timer.current);
      pending.current?.abort();
    };
  }, []);

  const onChange = (value: string) => {
    setQ(value);
    setFailed(false);
    setGroups([]);
    if (timer.current) clearTimeout(timer.current);
    pending.current?.abort();
    const needle = value.trim();
    if (needle.length < 2) {
      setLoading(false);
      setGroups([]);
      setOpen(false);
      return;
    }
    const request = new AbortController();
    pending.current = request;
    setLoading(true);
    setOpen(true);
    timer.current = setTimeout(async () => {
      try {
        const res = await clientFetch(`/api/${global?'search':'buses'}?q=${encodeURIComponent(needle)}`, { signal: request.signal });
        const json = await res.json();
        if (!res.ok) throw new Error("Pencarian gagal");
        if (request.signal.aborted) return;
        setGroups(global ? json.groups : [{ key: "bus", label: "Bus", hits: json.slice(0, 8).map((bus: { no_polisi: string; route: string | null }) =>
          ({ title: bus.no_polisi, subtitle: bus.route ?? "", href: "/branding/buses?q=" + encodeURIComponent(bus.no_polisi) })) }]);
      } catch {
        if (request.signal.aborted) return;
        setGroups([]);
        setFailed(true);
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    }, 250);
  };

  const go = async (href: string) => {
    if(!(await canNavigate(href)))return;
    if (timer.current) clearTimeout(timer.current);
    pending.current?.abort();
    setOpen(false);
    setQ("");
    router.push(href);
  };

  const total = groups.reduce((n, g) => n + g.hits.length, 0);

  return (
    <div className="global-search" ref={boxRef}
      onKeyDown={event => {
        if (open && ["ArrowDown", "ArrowUp"].includes(event.key)) {
          event.preventDefault();
          const list = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("input,.gs-hit,.gs-all"));
          const index = list.indexOf(document.activeElement as HTMLElement);
          list[(index + (event.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
        }
        if (event.key === "Escape") {
          boxRef.current?.querySelector("input")?.focus();
          setOpen(false);
        }
      }}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}>
      <ActionForm
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim().length >= 2) go(`${global?'/search':'/branding/buses'}?q=${encodeURIComponent(q.trim())}`);
        }}
      >
        <Search size={18} aria-hidden />
        <kbd aria-hidden>Ctrl K</kbd>
        <input
          name="q"
          value={q}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => {
            if (q.trim().length >= 2 && !failed) setOpen(true);
          }}
          placeholder="Cari…"
          enterKeyHint="search"
          aria-describedby="search-help" aria-keyshortcuts="Control+k Meta+k"
          aria-label="Pencarian global"
          autoComplete="off"
        />
      </ActionForm>
      <span id="search-help" className="sr-only">
        {global ? "Cari nopol, brand, klaim atau menu. " : "Cari bus. "}Ketik minimal dua karakter.
      </span>
      {open && q.trim().length >= 2 && (
        <div className="gs-dropdown">
          {loading && <div role="status" className="gs-empty">Mencari…</div>}
          {failed && <div role="alert" className="gs-empty">Pencarian gagal. <button type="button" className="btn small ghost" onClick={() => { boxRef.current?.querySelector("input")?.focus(); onChange(q); }}>Coba lagi</button></div>}
          {!failed && !loading && total === 0 && (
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
