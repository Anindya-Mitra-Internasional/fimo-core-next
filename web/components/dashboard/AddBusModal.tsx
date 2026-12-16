"use client";
import DialogLayer from "@/components/DialogLayer";
import {navigateWithFeedback} from "@/lib/feedback-router";
import {clientFetch} from '@/lib/client-request';

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { PLACEMENTS } from "@/lib/branding";

interface FreeBus {
  id: string;
  no_polisi: string;
  hull_no: string | null;
  bus_type: string | null;
  route: string | null;
}

/**
 * Popup Tambah Bus ke grup transaksi (fitur GRANT branding.addbus,
 * migration 0022). Daftar bus bebas dimuat dari API pada periode grup;
 * snapshot harga dihitung server sama seperti booking baru.
 * Portal ke <body> — alasan sama seperti OverrideTotalModal.
 */
export default function AddBusModal({
  transactionId,
  label,
  startDate,
  endDate,
  defaultPlacement,
  onClose,
}: {
  transactionId: string;
  label: string;
  startDate: string;
  endDate: string;
  defaultPlacement: string;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [buses, setBuses] = useState<FreeBus[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busId, setBusId] = useState("");
  const [placement, setPlacement] = useState(defaultPlacement);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams({ start: startDate, end: endDate, transaction_id: transactionId });
    clientFetch(`/api/bookings/available?${q}`)
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error ?? "Gagal memuat daftar bus.");
        return r.json();
      })
      .then((j) => setBuses(j.buses ?? []))
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Gagal memuat daftar bus."));
  }, [transactionId, startDate, endDate]);

  if (!mounted) return null;

  const submit = async () => {
    if (!busId) return;
    setBusy(true);
    setError(null);
    try {
      const r = await clientFetch(`/api/bookings/${transactionId}/buses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bus_id: busId, placement }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.message ?? "Gagal menambahkan bus.");
      const next = new URL(window.location.href);
      next.searchParams.set("ok", j.priced ? "booking-diubah" : "booking-tanpa-harga");
      if (j.warn) next.searchParams.set("warn", j.warn); else next.searchParams.delete("warn");
      navigateWithFeedback(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menambahkan bus.");
      setBusy(false);
    }
  };

  return createPortal(
    <DialogLayer className="ov-overlay" label="Tambah bus ke grup" dismiss={() => { if (!busy) onClose(); }}>
      <div className="ov-panel">
        <div className="ov-head">
          <div>
            <h3 style={{ margin: 0 }}>Tambah Bus ke Grup</h3>
            <div className="muted small-text">{label}</div>
          </div>
          <button type="button" className="btn ghost small" onClick={onClose} disabled={busy}>Tutup</button>
        </div>

        <div className="ov-summary">
          <div><span>Periode grup</span><strong>{startDate} → {endDate}</strong></div>
          <div><span>Bus bebas pada periode ini</span><strong>{buses === null ? "…" : `${buses.length} bus`}</strong></div>
        </div>

        <label htmlFor="ab-bus">Bus yang ditambahkan</label>
        {loadError ? (
          <div className="alert error">{loadError}</div>
        ) : buses === null ? (
          <p className="muted small-text">Memuat daftar bus…</p>
        ) : buses.length === 0 ? (
          <p className="muted small-text">Tidak ada bus bebas pada periode grup ini — semua bus sudah terbooking atau sudah menjadi anggota grup.</p>
        ) : (
          <select id="ab-bus" value={busId} onChange={(e) => setBusId(e.target.value)} disabled={busy}>
            <option value="">— Pilih bus —</option>
            {buses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.no_polisi}{b.hull_no ? ` · Lambung ${b.hull_no}` : ""}{b.route ? ` · ${b.route}` : ""}{b.bus_type ? ` · ${b.bus_type}` : ""}
              </option>
            ))}
          </select>
        )}

        <label htmlFor="ab-placement" style={{ marginTop: 10 }}>Penempatan</label>
        <select id="ab-placement" value={placement} onChange={(e) => setPlacement(e.target.value)} disabled={busy}>
          {Object.entries(PLACEMENTS).map(([code, labelText]) => (
            <option key={code} value={code}>{labelText}</option>
          ))}
        </select>
        <p className="muted small-text" style={{ marginTop: 6 }}>
          Harga mengikuti snapshot anggota grup. Jika belum ada anggota berharga, tarif dihitung dari pricelist aktif.
        </p>

        {error && <div className="alert error" style={{ marginTop: 8 }}>{error}</div>}

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Batal</button>
          <button type="button" className="btn" onClick={submit} disabled={busy || !busId}>
            {busy ? "Menyimpan…" : "Tambahkan Bus"}
          </button>
        </div>
      </div>
    </DialogLayer>,
    document.body,
  );
}
