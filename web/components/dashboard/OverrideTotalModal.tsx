"use client";
import DialogLayer from "@/components/DialogLayer";
import {clientFetch} from '@/lib/client-request';

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { formatRupiah } from "@/lib/branding";
import type { TotalAdjustment } from "@/lib/branding";

interface HistoryItem {
  id: string;
  computed_total: string;
  adjusted_total: string;
  percent: string;
  reason: string;
  is_active: boolean;
  created_by_name: string | null;
  created_at: string;
}

const pct = (percent: string) => (percent.startsWith("-") || /^0(?:[.,]0+)?$/.test(percent) ? "" : "+") + percent.replace(".",",") + "%";

/**
 * Popup override total (nego). Dua langkah sesuai alur kerja: isi total
 * kesepakatan + alasan, lalu popup konfirmasi ringkasan sebelum menyimpan.
 * Rasio dihitung ulang di server dari snapshot terkini (kunci rasio).
 */
export default function OverrideTotalModal({
  groupKey,
  label,
  originalTotal,
  active,
  currentEffective,
  onClose,
}: {
  groupKey: string;
  label: string;
  originalTotal: string;
  currentEffective: string;
  active: TotalAdjustment | null;
  onClose: () => void;
}) {

  const [step, setStep] = useState<"edit" | "confirm" | "confirm-remove">("edit");
  const [total, setTotal] = useState<string>(currentEffective.replace(/\.0+$/,""));
  const [reason, setReason] = useState<string>(active?.reason ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  // Portal ke <body>: <main class="page-enter"> ber-transform permanen
  // (animation fill both) sehingga position:fixed di dalamnya terhitung
  // terhadap kotak halaman, bukan viewport — popup tertinggal di atas
  // saat halaman di-scroll. Pola sama seperti ConfirmDelete (1.0.1 D.2).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    clientFetch(`/api/bookings/${encodeURIComponent(groupKey)}/adjustments`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((j) => setHistory(j.items ?? []))
      .catch(() => setHistory([]));
  }, [groupKey]);

  const parsed=total.replace(/[^\d]/g,"");
  const [quote,setQuote]=useState<{input:string;difference:string;percent:string;ratio:string;changed:boolean}|null>(null);
  useEffect(()=>{
    if(!/^\d{1,18}$/.test(parsed)) return;
    const controller=new AbortController();
    clientFetch(`/api/bookings/${groupKey}/adjustments/preview?total=${encodeURIComponent(parsed)}`,{signal:controller.signal})
      .then(r=>r.ok?r.json():null).then(q=>{if (!controller.signal.aborted) setQuote(q && {...q,input:parsed});})
      .catch(()=>{if(!controller.signal.aborted) setQuote(null);});
    return ()=>controller.abort();
  },[parsed,groupKey]);
  const valid=quote?.input===parsed && quote.changed && reason.trim().length>0;
  const diff=quote?.difference ?? "0";
  async function submit(remove = false) {
    setBusy(true);
    setError(null);
    try {
      const res = await clientFetch(`/api/bookings/${groupKey}/adjustments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          remove
            ? { action: "remove" }
            : { adjusted_total: parsed, reason: reason.trim() },
        ),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.message ?? "Gagal menyimpan.");
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan.");
      setBusy(false);
    }
  }

  if (!mounted) return null;
  return createPortal(
    <DialogLayer className="ov-overlay" label="Override total transaksi" dismiss={() => { if (!busy) onClose(); }}>
      <div className="ov-panel">
        <div className="ov-head">
          <div>
            <h3 style={{ margin: 0 }}>Override Total (Nego)</h3>
            <div className="muted small-text">{label}</div>
          </div>
          <button type="button" className="btn ghost small" onClick={onClose} disabled={busy}>Tutup</button>
        </div>

        {step === "edit" && (
          <>
            <div className="ov-summary">
              <div><span>Total pricelist (PPN)</span><strong>{formatRupiah(originalTotal)}</strong></div>
              {active && (
                <div><span>Sedang berlaku (nego {pct(active.percent)})</span><strong>{formatRupiah(currentEffective)}</strong></div>
              )}
            </div>
            <label htmlFor="ov-total">Total kesepakatan nego (termasuk PPN)</label>
            <input
              id="ov-total"
              inputMode="numeric"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
              placeholder="cth. 2500000000"
            />
            <div className="muted small-text" style={{ marginTop: 6 }}>
              {quote?.input === parsed
                ? <>Rasio kesepakatan: <strong>{quote?.ratio.replace(".", ",")}x</strong> ({pct(quote?.percent ?? "0")}) · Selisih {formatRupiah(diff)} dari pricelist. Rasio ini yang dikunci — total efektif mengikuti perubahan data dengan persentase yang sama.</>
                : "Isi total hasil nego. Snapshot & pricelist tidak diubah."}
            </div>
            <label htmlFor="ov-reason" style={{ marginTop: 12 }}>Alasan (wajib, masuk catatan audit)</label>
            <textarea id="ov-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="cth. Nego ulang kontrak 2027 — disepakati pada rapat 11 Nov" />
            {error && <div className="alert error" style={{ marginTop: 10 }}>{error}</div>}
            <div className="ov-actions">
              {active && (
                <button type="button" className="btn ghost small" onClick={() => setStep("confirm-remove")} disabled={busy}>
                  Cabut penyesuaian
                </button>
              )}
              <span style={{ flex: 1 }} />
              <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Batal</button>
              <button type="button" className="btn" onClick={() => setStep("confirm")} disabled={!valid || busy}>
                Tinjau &amp; Simpan
              </button>
            </div>
            {history.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <div className="small-text" style={{ fontWeight: 600, marginBottom: 6 }}>Riwayat penyesuaian grup ini</div>
                {history.map((h) => (
                  <div key={h.id} className="ov-history">
                    <span>{new Date(h.created_at).toLocaleDateString("id-ID")} · {h.created_by_name ?? "—"}</span>
                    <span>{formatRupiah(h.computed_total)} → {formatRupiah(h.adjusted_total)} ({pct(h.percent)})</span>
                    <span className="muted">{h.reason}{h.is_active ? " · AKTIF" : ""}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {step === "confirm" && (
          <>
            <p className="small-text">
              Total ini dipakai di <strong>tabel Branding, laporan, resume dashboard, dan surat</strong>.
              Pricelist dan snapshot asli tidak berubah; penyesuaian tercatat di audit dengan alasanmu.
            </p>
            <div className="ov-summary">
              <div><span>Total pricelist</span><strong>{formatRupiah(originalTotal)}</strong></div>
              <div><span>Total kesepakatan</span><strong>{formatRupiah(parsed)}</strong></div>
              <div><span>Selisih / rasio</span><strong>{formatRupiah(diff)} · {quote?.ratio.replace(".", ",")}x ({pct(quote?.percent ?? "0")})</strong></div>
              <div><span>Alasan</span><strong style={{ textAlign: "right" }}>{reason.trim()}</strong></div>
            </div>
            {error && <div className="alert error" style={{ marginTop: 10 }}>{error}</div>}
            <div className="ov-actions">
              <button type="button" className="btn ghost" onClick={() => setStep("edit")} disabled={busy}>Kembali</button>
              <span style={{ flex: 1 }} />
              <button type="button" className="btn" onClick={() => submit(false)} disabled={busy}>
                {busy ? "Menyimpan…" : "Ya, Simpan Penyesuaian"}
              </button>
            </div>
          </>
        )}

        {step === "confirm-remove" && (
          <>
            <p className="small-text">
              Cabut penyesuaian aktif? Total grup ini kembali ke nilai pricelist/snapshot.
              Riwayat penyesuaian tetap tersimpan di catatan audit.
            </p>
            {error && <div className="alert error" style={{ marginTop: 10 }}>{error}</div>}
            <div className="ov-actions">
              <button type="button" className="btn ghost" onClick={() => setStep("edit")} disabled={busy}>Kembali</button>
              <span style={{ flex: 1 }} />
              <button type="button" className="btn" onClick={() => submit(true)} disabled={busy}>
                {busy ? "Memproses…" : "Ya, Cabut"}
              </button>
            </div>
          </>
        )}
      </div>
    </DialogLayer>,
    document.body,
  );
}
