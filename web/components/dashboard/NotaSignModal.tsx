"use client";
import ActionForm from '@/components/ActionForm';


import { mutateNota } from "@/app/branding/documents/actions";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { PenLine } from "lucide-react";

/**
 * Check & Sign Nota Dinas (migration 0025).
 *
 * Tombol "Check & Sign" di kolom Aksi tabel Nota Dinas + modal portal
 * (pola OverrideTotalModal): pratinjau PDF nota untuk diperiksa ("check"),
 * pratinjau PNG TTD milik user yang login, lalu "Tanda Tangani" ("sign").
 * TTD + nama penandatangan DIBEKUKAN di baris nota saat sign — mengganti
 * TTD di Manajemen User tidak mengubah nota yang sudah ditandatangani.
 * Sign hanya selagi DRAFT/EDITED; nota FINAL tidak menampilkan tombol ini.
 * Toggle "Boleh menandatangani" (migration 0027): bila superadmin
 * menonaktifkan penandatanganan akun ini (profiles.can_sign=false),
 * tombol sign nonaktif dengan pesan berbeda dari "belum upload TTD".
 */
export default function NotaSignModal({
  notaId,
  number,
  brandLabel,
  skema,
  status,
  signedByName,
  signedAt,
  mySignature,
}: {
  notaId: string;
  number: string;
  brandLabel: string;
  skema: string;
  status: string;
  signedByName: string | null;
  signedAt: string | null;
  mySignature: { has: boolean; canSign: boolean; previewUrl: string | null; displayName: string };
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open ]);

  const signedDate = signedAt
    ? new Date(signedAt).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })
    : null;

  return (
    <>
      <button type="button" className="btn small" onClick={() => setOpen(true)}>
        <PenLine size={13} /> {signedAt ? "Tanda Tangani Ulang" : "Check & Sign"}
      </button>
      {open && mounted && createPortal(
        <div className="ov-overlay" role="dialog" aria-modal="true" aria-label={`Check & Sign Nota Dinas ${number}`}>
          <div className="ov-panel" style={{ maxWidth: 720 }}>
            <div className="ov-head">
              <div>
                <h3 style={{ margin: 0 }}>Check &amp; Sign — Nota Dinas</h3>
                <div className="muted small-text">{number}</div>
              </div>
              <button type="button" className="btn ghost small" onClick={() => setOpen(false)}>Tutup</button>
            </div>

            <div className="ov-summary">
              <div><span>Booking</span><strong>{brandLabel}</strong></div>
              <div><span>Skema</span><strong>{skema}</strong></div>
              <div><span>Status</span><strong>{status}</strong></div>
              {signedAt && (
                <div><span>Ditandatangani</span><strong>{signedByName ?? "—"} · {signedDate}</strong></div>
              )}
            </div>

            <div className="small-text" style={{ fontWeight: 600, marginBottom: 6 }}>
              Periksa isi nota (PDF)
            </div>
            <iframe
              src={`/api/branding/nota/${notaId}/pdf`}
              title={`Pratinjau Nota Dinas ${number}`}
              style={{ width: "100%", height: 420, border: "1px solid var(--border)", borderRadius: 12, background: "var(--surface)" }}
            />

            <div className="small-text" style={{ fontWeight: 600, margin: "14px 0 6px" }}>
              Tanda tangan Anda
            </div>
            {mySignature.has && !mySignature.canSign && (
              <div className="alert error" style={{ marginBottom: 10 }}>
                Penandatanganan untuk akun Anda dinonaktifkan oleh admin. Hubungi admin bila ini perlu
                diaktifkan kembali.
              </div>
            )}
            {mySignature.has && mySignature.previewUrl ? (
              <div>
                <img
                  src={mySignature.previewUrl}
                  alt={`Tanda tangan ${mySignature.displayName}`}
                  style={{
                    maxWidth: 240,
                    maxHeight: 80,
                    display: "block",
                    background: "repeating-conic-gradient(#ddd 0% 25%, #fff 0% 50%) 0 0 / 12px 12px",
                    border: "1px solid var(--border)",
                    borderRadius: 6,
                    padding: 4,
                  }}
                />
                <div className="muted small-text" style={{ marginTop: 6 }}>
                  Akan tercetak sebagai: <strong>{mySignature.displayName}</strong>
                  {signedAt && " — tanda tangan ulang akan menggantikan tanda tangan sebelumnya."}
                </div>
              </div>
            ) : (
              <div className="alert error">
                Anda belum mengunggah TTD. Atur di{" "}
                <Link href="/admin/users">Manajemen User</Link> sebelum menandatangani.
              </div>
            )}

            <div className="ov-actions">
              <button type="button" className="btn ghost" onClick={() => setOpen(false)}>Batal</button>
              <span style={{ flex: 1 }} />
              <ActionForm action={mutateNota.bind(null,notaId,"sign")}>

                <button
                  type="submit"
                  className="btn primary"
                  disabled={!mySignature.has || !mySignature.canSign}
                  title={
                    !mySignature.has
                      ? "Unggah TTD di Manajemen User terlebih dahulu"
                      : !mySignature.canSign
                        ? "Penandatanganan untuk akun Anda dinonaktifkan oleh admin"
                        : undefined
                  }
                >
                  {signedAt ? "Tanda Tangani Ulang" : "Tanda Tangani"}
                </button>
              </ActionForm>
            </div>
            <p className="muted small-text" style={{ marginBottom: 0 }}>
              Menandatangani tidak mem-finalkan nota — Finalkan tetap dilakukan terpisah sesudahnya.
            </p>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
