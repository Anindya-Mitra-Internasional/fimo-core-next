"use client";
import ActionForm from '@/components/ActionForm';


import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Trash2 } from "lucide-react";

/**
 * Tombol aksi berbahaya dengan modal konfirmasi in-app (bukan window.confirm).
 * Modal dirender lewat portal ke <body> (revisi 1.0.1 D.2): overlay selalu
 * menutupi seluruh viewport dan tampil di tengah layar, tidak lagi terikat
 * area konten modul (kontainer ber-transform pada .page-enter sebelumnya
 * menjebak position:fixed di dalam area modul).
 * "Ya, ..." men-submit form POST yang sama persis seperti sebelumnya.
 * Default-nya perilaku hapus (dipakai semua pemanggil lama); untuk aksi
 * lain (reset password, nonaktifkan akun — Irisan 6) isi title /
 * confirmLabel / confirmClassName / icon sesuai aksinya.
 */
export default function ConfirmDelete({
  action,
  fields = {},
  label = "Hapus",
  message,
  triggerClassName = "btn danger small",
  triggerStyle,
  title = "Hapus data ini?",
  confirmLabel = "Ya, hapus",
  confirmClassName = "btn danger",
  icon,
  ariaLabel = "Konfirmasi hapus",
  disabled = false,
}: {
  action: string | ((form: FormData) => Promise<import("@/lib/request-error").ActionResult|void>);
  fields?: Record<string, string>;
  label?: string;
  message: string;
  triggerClassName?: string;
  triggerStyle?: CSSProperties;
  title?: string;
  confirmLabel?: string;
  confirmClassName?: string;
  icon?: ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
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

  return (
    <>
      <button type="button" className={triggerClassName} style={triggerStyle} disabled={disabled} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && mounted && createPortal(
        <div className="modal-backdrop" onClick={() => setOpen(false)} role="presentation">
          <div className="modal-card" onClick={(e) => e.stopPropagation()} role="alertdialog" aria-modal="true" aria-label={ariaLabel}>
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <span className="modal-icon">{icon ?? <Trash2 size={19} />}</span>
              <div>
                <h3 style={{ margin: "0 0 5px", fontSize: 16.5 }}>{title}</h3>
                <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>{message}</p>
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setOpen(false)}>Batal</button>
              <ActionForm method={typeof action === "string" ? "post" : undefined} action={action}>
                {Object.entries(fields).map(([k, v]) => (
                  <input key={k} type="hidden" name={k} value={v} />
                ))}
                <button type="submit" className={confirmClassName}>{confirmLabel}</button>
              </ActionForm>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
