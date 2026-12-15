"use client";
import {navigateWithFeedback} from "@/lib/feedback-router";
import {clientFetch} from '@/lib/client-request';

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, ExternalLink, X } from "lucide-react";

type Notice = { id: string; event_type: string; module_code: string; severity: string; title: string; description: string; href: string; occurred_at: string; expires_at: string | null; read_at: string | null; dismissed_at: string | null; ignored_at: string | null };
/** Parse JSON secara defensif: bila server/edge membalas HTML (halaman error
 * 500 / 1102) jangan lempar mentah error parse JS ke pengguna — kembalikan
 * null supaya pemanggil memakai pesan ramah. (Laporan user 1 Des 15:51:
 * banner mentah "Unexpected token '<', '<!DOCTYPE ...' is not valid JSON".) */
const parseJson = async (response: Response): Promise<Record<string, unknown> | null> => {
  const text = await response.text();
  try { return JSON.parse(text) as Record<string, unknown>; } catch { return null; }
};
const MODULES: Record<string, string> = { branding: "Branding", claim: "Klaim Subsidi", spm: "Denda SPM" };
const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value));
const referenceFromHref = (href: string) => new URL(href, "https://fimo.invalid").searchParams.get("ref") ?? "";
const endDateFromHref = (href: string) => new URL(href, "https://fimo.invalid").searchParams.get("end") ?? "";
/** Tanggal hari ini di WIB sebagai YYYY-MM-DD (perbandingan hari kalender, bukan jam). */
const jakartaDateParts = (d: Date) => new Intl.DateTimeFormat("en", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
const jakartaDateOf = (d: Date) => { const get = (t: string) => jakartaDateParts(d).find((x) => x.type === t)?.value ?? ""; return `${get("year")}-${get("month")}-${get("day")}`; };
const daysUntil = (endISO: string) => Math.round((Date.parse(`${endISO}T00:00:00Z`) - Date.parse(`${jakartaDateOf(new Date())}T00:00:00Z`)) / 86400000);
const DATE_SHORT_ID = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" });
const endDateLabel = (endISO: string) => DATE_SHORT_ID.format(new Date(`${endISO}T00:00:00Z`));
type Compact = { title: string; badge?: { label: string; tone: "warn" | "critical" }; entity?: string; desc: string; note?: string };
/** Kartu compact Branding — diparsing dari redaksi baku generator pengingat
 * (lib/notifications.ts); tanggal akhir dari param `end` di href (paling andal —
 * expires_at bisa ditulis ulang ke now() oleh logika retire sync). Gagal parse
 * -> null (pemanggil memakai redaksi asli). Nomor referensi TIDAK ditampilkan. */
const compactBranding = (n: Notice): Compact | null => {
  const end = endDateFromHref(n.href) || (n.expires_at ? jakartaDateOf(new Date(n.expires_at)) : "");
  const company = n.description.match(/Masa pemasangan branding (.+?) \(referensi /)?.[1];
  const count = n.description.match(/pada (\d+) armada akan berakhir/)?.[1];
  if (!end || !company || !count) return null;
  const days = daysUntil(end);
  const badge = days < 0 ? { label: `Berakhir ${-days} hari lalu`, tone: "critical" as const }
    : days === 0 ? { label: "Hari ini", tone: "critical" as const }
    : days <= 7 ? { label: `H-${days}`, tone: "critical" as const }
    : { label: `H-${days}`, tone: "warn" as const };
  return { title: "Masa Branding Akan Berakhir", badge, entity: company, desc: `${count} armada · Berakhir ${endDateLabel(end)}` };
};
/** Kartu compact Klaim — diparsing dari redaksi baku trigger
 * notify_claim_status_change (migration 0028). Nomor klaim TIDAK tersedia di
 * payload notifikasi (hanya entity_id uuid) — batasan: entitas bold memakai
 * nama operator + periode. Catatan revisi (bila ada) dipertahankan sebagai
 * baris kedua karena itu isi, bukan narasi. */
const compactClaim = (n: Notice): Compact | null => {
  const m = n.description.match(/^Klaim Subsidi (.+?) — (.+?)\. Status: (.+?) → (.+?)\. Diperbarui oleh:/);
  if (!m) return null;
  return { title: n.title, entity: m[2], desc: `${m[1]} · ${m[3]} → ${m[4]}`, note: n.description.match(/ Catatan: (.*)$/)?.[1] };
};
const compactOf = (n: Notice): Compact | null => n.module_code === "branding" ? compactBranding(n) : n.module_code === "claim" ? compactClaim(n) : null;

export default function NotificationCenter({ fullPage = false, canCreateLetter = false }: { fullPage?: boolean; canCreateLetter?: boolean }) {
  const [rows, setRows] = useState<Notice[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  /** Mobile (≤600px, sama dengan breakpoint CSS): panel awal maks 3 kartu +
   * tombol "Muat Lebih Banyak" (+3 per klik). Desktop: 8 seperti existing. */
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 600px)").matches);
  const [visible, setVisible] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 600px)").matches ? 3 : 8);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 600px)");
    const apply = () => setIsMobile(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  const [open, setOpen] = useState(fullPage);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState("");
  const bellRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openRef = useRef(open);
  useEffect(() => { openRef.current = open; }, [open]);
  // Reset jumlah tampil tiap panel dibuka / saat pindah mobile<->desktop.
  useEffect(() => { if (open) setVisible(isMobile ? 3 : 8); }, [open, isMobile]);
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);
  /** Durasi animasi tutup — HARUS sama dengan .notification-popover.is-closing di globals.css. */
  const CLOSE_MS = 180;
  const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** Tutup panel dengan animasi keluar (kecuali reduced-motion: langsung hilang). */
  const closePanel = useCallback(() => {
    if (!openRef.current || closeTimer.current) return;
    if (prefersReducedMotion()) { setOpen(false); return; }
    setClosing(true);
    closeTimer.current = setTimeout(() => { closeTimer.current = null; setOpen(false); setClosing(false); }, CLOSE_MS);
  }, []);
  const togglePanel = useCallback(() => {
    if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; setClosing(false); return; }
    if (openRef.current) closePanel(); else setOpen(true);
  }, [closePanel]);
  // Auto-close: klik kiri mouse di luar panel (dan di luar lonceng) menutup panel.
  // mousedown dipakai supaya klik lonceng tidak sempat menutup-lalu-membuka: mousedown
  // di lonceng diabaikan di sini (bellRef), lalu click-nya yang men-toggle via togglePanel.
  useEffect(() => {
    if (fullPage || !open) return;
    const onDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const t = e.target as Node | null;
      if (!t) return;
      if (popoverRef.current?.contains(t)) return;
      if (bellRef.current?.contains(t)) return;
      closePanel();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector('dialog[open]')) {
        closePanel();
        bellRef.current?.querySelector("button")?.focus();
      }
    };
    const onFocus = (event: FocusEvent) => {
      if (!bellRef.current?.contains(event.target as Node)) closePanel();
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open, fullPage, closePanel]);
  const refresh = useCallback(async () => {
    try {
      const response = await clientFetch(`/api/notifications?offset=${fullPage ? page * 100 : 0}${fullPage ? "&history=1" : ""}`, { cache: "no-store" });
      const json = await parseJson(response);
      if (!response.ok) throw new Error(typeof json?.error === "string" ? json.error : "Notifikasi tidak dapat dimuat.");
      if (!json || !Array.isArray(json.notifications)) throw new Error("Notifikasi tidak dapat dimuat.");
      setRows(json.notifications as Notice[]);
      setUnreadCount(Number(json.unreadCount ?? 0));
      setTotalCount(Number(json.totalCount ?? 0));
      setError("");
    } catch (err) { setError(err instanceof Error ? err.message : "Notifikasi tidak dapat dimuat."); }
  }, [fullPage, page]);
  useEffect(() => { void refresh(); }, [refresh]);
  const update = async (action: string, id?: string) => {
    try {
      const response = await clientFetch(action==="read_all"?"/api/notifications/read-all":`/api/notifications/${id}/state`, { method: action==="read_all"?"POST":"PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
      if (!response.ok) {
        const json = await parseJson(response);
        setError(typeof json?.error === "string" ? json.error : "Perubahan notifikasi gagal disimpan.");
        return;
      }
      await refresh();return true;
    } catch { setError("Perubahan notifikasi gagal disimpan.");return false; }
  };
  const ordered = [...rows].sort((a, b) => (a.severity === "critical" ? 0 : 1) - (b.severity === "critical" ? 0 : 1) || Date.parse(b.occurred_at) - Date.parse(a.occurred_at));
  const unread = unreadCount;
  const popup = rows.find((n) => n.severity === "critical" && !n.read_at && !n.dismissed_at && !n.ignored_at);

  /** Isi kartu compact: judul singkat + badge countdown (branding) / entitas bold
   * + deskripsi satu baris padat. Gagal parse -> redaksi asli (fallback aman). */
  const cardBody = (n: Notice) => {
    const c = compactOf(n);
    if (!c) return <><strong>{n.title}</strong><p>{n.description}</p></>;
    return <>
      <div className="notification-compact-head">
        <strong>{c.title}</strong>
        {c.badge && <span className={`notification-countdown ${c.badge.tone}`}>{c.badge.label}</span>}
      </div>
      {c.entity && <strong className="notification-entity">{c.entity}</strong>}
      <p className="notification-compact-desc">{c.desc}</p>
      {c.note && <p className="notification-compact-note">Catatan: {c.note}</p>}
    </>;
  };

  const list = (limit?: number, showDismissed = false) => (showDismissed ? ordered : ordered.filter((n) => !n.dismissed_at)).slice(0, limit).map((n) => (
    <article className={`notification-row ${n.severity} ${n.read_at ? "is-read" : "is-unread"}`} key={n.id}>
      <div className="notification-row-top"><span className="notification-module">{MODULES[n.module_code] ?? n.module_code} · {n.dismissed_at ? "Disembunyikan" : n.ignored_at ? "Diabaikan" : n.read_at ? "Dibaca" : "Belum dibaca"}</span><time>{dateLabel(n.occurred_at)}</time></div>
      {cardBody(n)}
      <div className="notification-row-actions">
        <Link href={n.href} onClick={() => { if (!n.read_at) void update("read", n.id); closePanel(); }}><ExternalLink size={14} /> Buka detail</Link>
        <div>{!n.read_at && <button type="button" onClick={() => void update("read", n.id)}>Tandai dibaca</button>} <button type="button" onClick={() => void update("dismiss", n.id)}>Sembunyikan</button></div>
      </div>
    </article>
  ));
  const activeCount = ordered.filter((n) => !n.dismissed_at).length;

  return <>
    {!fullPage && <div className="notification-center" ref={bellRef}>
      <button type="button" className="notification-bell" aria-label={`Notifikasi${unread ? `, ${unread} belum dibaca` : ""}`} aria-expanded={open} onClick={togglePanel}>
        <Bell size={19} />{unread > 0 && <span className="notification-count">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && <div className={closing ? "notification-popover is-closing" : "notification-popover"} ref={popoverRef}><header><strong>Notifikasi</strong><div><button type="button" title="Tandai semua dibaca" onClick={() => void update("read_all")}><CheckCheck size={16} /></button><button type="button" title="Tutup" onClick={closePanel}><X size={16} /></button></div></header>{error && <p className="notification-error" role="alert">{error}</p>}{rows.length ? list(visible) : !error && <p className="notification-empty">Belum ada notifikasi.</p>}{isMobile && visible < activeCount && <button type="button" className="notification-load-more" onClick={() => setVisible((v) => v + 3)}>Muat Lebih Banyak</button>}<Link className="notification-all" href="/notifications" onClick={closePanel}>Lihat semua notifikasi</Link></div>}
    </div>}
    {fullPage && <section className="card notification-history"><div className="notification-history-head"><div><h2>Notifikasi</h2><p className="muted">Riwayat sesuai akses modul akun Anda · {totalCount} notifikasi</p></div><button type="button" className="btn small" onClick={() => void update("read_all")}><CheckCheck size={15} /> Tandai semua dibaca</button></div>{error && <p className="notification-error" role="alert">{error}</p>}{rows.length ? list(undefined, true) : !error && <p className="notification-empty">Belum ada notifikasi.</p>}{totalCount > 100 && <div className="notification-pagination"><button className="btn ghost small" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Sebelumnya</button><span>Halaman {page + 1} dari {Math.ceil(totalCount / 100)}</span><button className="btn ghost small" disabled={(page + 1) * 100 >= totalCount} onClick={() => setPage((p) => p + 1)}>Berikutnya</button></div>}</section>}
    {!fullPage && popup && <div className="notification-modal-backdrop" role="presentation"><section className="notification-modal" role="alertdialog" aria-modal="true" aria-labelledby="critical-notification-title"><span className="notification-critical-label">Peringatan penting</span>{(() => { const c = compactOf(popup); return c ? <><div className="notification-compact-head"><h2 id="critical-notification-title">{c.title}</h2>{c.badge && <span className={`notification-countdown ${c.badge.tone}`}>{c.badge.label}</span>}</div>{c.entity && <strong className="notification-entity">{c.entity}</strong>}<p className="notification-compact-desc">{c.desc}</p>{c.note && <p className="notification-compact-note">Catatan: {c.note}</p>}</> : <><h2 id="critical-notification-title">{popup.title}</h2><p>{popup.description}</p></>; })()}<div className="notification-modal-actions"><button type="button" className="btn ghost" onClick={() => void update("ignore", popup.id)}>Abaikan</button>{canCreateLetter ? <Link className="btn primary" href={`/branding/surat-berakhir?ref=${encodeURIComponent(referenceFromHref(popup.href))}&end=${encodeURIComponent(endDateFromHref(popup.href))}`} onClick={(event) => { event.preventDefault(); void update("open_critical", popup.id).then(ok => ok ? navigateWithFeedback(`/branding/surat-berakhir?ref=${encodeURIComponent(referenceFromHref(popup.href))}&end=${encodeURIComponent(endDateFromHref(popup.href))}`) : undefined); }}>Buat Surat Pemberitahuan ke Client</Link> : <Link className="btn primary" href={popup.href} onClick={(event) => { event.preventDefault(); void update("open_critical", popup.id).then(ok => ok ? navigateWithFeedback(popup.href) : undefined); }}>Buka transaksi</Link>}</div></section></div>}
  </>;
}
