"use client";

import { useEffect, useRef, useState } from "react";
import {useFeedbackRouter as useRouter} from "@/lib/feedback-router";
import { Columns3, RotateCcw, RefreshCw, Search } from "lucide-react";
import { tableHref } from "./types";

export interface ToolbarFilter {
  name: string;
  label: string;
  options: { value: string; label: string }[];
}

/**
 * Toolbar tabel: pencarian global (debounce → URL), filter per kolom,
 * reset, refresh, dan toggle visibilitas kolom (state sesi halaman;
 * penyimpanan preferensi per pengguna menyusul keputusan owner).
 */
export function TableToolbar({
  basePath,
  params,
  searchName = "q",
  searchPlaceholder = "Cari…",
  filters = [],
  columns = [],
  tableId,
  className,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  searchName?: string;
  searchPlaceholder?: string;
  filters?: ToolbarFilter[];
  columns?: { key: string; header: string }[];
  tableId?: string;
  className?: string;
}) {
  const router = useRouter();
  const [q, setQ] = useState(params[searchName] ?? "");
  const columnMenu = useRef<HTMLDivElement>(null);
  const [colOpen, setColOpen] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);


  useEffect(() => {
    if (!colOpen) return;
    const dismiss = (event: Event) => {
      if (!columnMenu.current?.contains(event.target as Node)) setColOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [colOpen]);

  const appliedQuery=params[searchName] ?? "";
  useEffect(() => { setQ(appliedQuery); }, [appliedQuery]);
  useEffect(() => () => { if(timer.current) clearTimeout(timer.current); }, []);
  const navigate=(patch:Record<string,string|number|undefined>)=>{
    if(timer.current)clearTimeout(timer.current);
    router.push(tableHref(basePath,params,patch),{scroll:false});
  };
  const search=(value:string)=>{
    setQ(value);
    if(timer.current)clearTimeout(timer.current);
    timer.current=setTimeout(()=>navigate({[searchName]:value||undefined,page:1}),450);
  };

  useEffect(() => {
    if (!tableId) return;
    const styleId = `dt-colstyle-${tableId}`;
    let el = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement("style");
      el.id = styleId;
      document.head.appendChild(el);
    }
    el.textContent = [...hidden].map((k) => `#${tableId} [data-col="${k}"]{display:none}`).join("\n");
    return () => { el?.remove(); };
  }, [hidden, tableId]);

  const hasActive = Boolean(q) || filters.some((f) => params[f.name]) || params.sort || (params.page && params.page !== "1");

  return (
    <div className={`dt-toolbar${className ? ` ${className}` : ""}`}>
      <div className="dt-search">
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(e) => search(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label="Pencarian"
        />
      </div>
      {filters.map((f) => (
        <label key={f.name} className="dt-filter">
          <span className="dt-filter-label">{f.label}</span>
          <select
            value={params[f.name] ?? ""}
            onChange={(e) => navigate({ [searchName]:q||undefined, [f.name]: e.target.value || undefined, page: 1 })}
            aria-label={f.label}
          >
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
      ))}
      {hasActive && (
        <button type="button" className="btn secondary dt-tool-btn" onClick={() => { if(timer.current)clearTimeout(timer.current); setQ(""); router.push(basePath, { scroll: false }); }}>
          <RotateCcw size={14} aria-hidden="true" /> Reset
        </button>
      )}
      <span className="dt-toolbar-spacer" />
      {columns.length > 0 && tableId && (
        <div className="dt-colmenu" ref={columnMenu} onKeyDown={e => {
          if (e.key === "Escape" && colOpen) {
            setColOpen(false);
            columnMenu.current?.querySelector("button")?.focus();
          }
        }}>
          <button type="button" className="btn secondary dt-tool-btn" onClick={() => setColOpen((v) => !v)} aria-expanded={colOpen}>
            <Columns3 size={14} aria-hidden="true" /> Kolom
          </button>
          {colOpen && (
            <div className="dt-colmenu-pop" role="group" aria-label="Visibilitas kolom">
              {columns.map((c) => (
                <label key={c.key}>
                  <input
                    type="checkbox"
                    checked={!hidden.has(c.key)}
                    onChange={(e) => setHidden((prev) => { const n = new Set(prev); if (e.target.checked) n.delete(c.key); else n.add(c.key); return n; })}
                  />
                  {c.header}
                </label>
              ))}
            </div>
          )}
        </div>
      )}
      <button type="button" className="btn secondary dt-tool-btn" onClick={() => router.refresh()} aria-label="Muat ulang data">
        <RefreshCw size={14} aria-hidden="true" /> Refresh
      </button>
    </div>
  );
}
