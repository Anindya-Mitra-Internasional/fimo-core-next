"use client";

import { useCallback, useEffect, useState } from "react";
import { CircleCheck, CircleX, Info, TriangleAlert, X } from "lucide-react";

export type ToastKind = "success" | "info" | "error" | "warning";
export type ToastMessage = { title: string; message?: string; kind?: ToastKind };
type ToastItem = ToastMessage & { id: number };

/** Send a message to the single FIMO toast stack from any client component. */
export function showToast(toast: ToastMessage) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<ToastMessage>("fimo:toast", { detail: toast }));
}

const ICONS = { success: CircleCheck, info: Info, error: CircleX, warning: TriangleAlert };

export default function ToastStack() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => setItems((current) => current.filter((item) => item.id !== id)), []);

  useEffect(() => {
    let nextId = 0;
    const show = (detail: ToastMessage) => {
      if (!detail?.title) return;
      const id = ++nextId;
      const item = { ...detail, kind: detail.kind ?? "success", id } satisfies ToastItem;
      setItems((current) => [...current.slice(-3), item]);
      window.setTimeout(() => dismiss(id), 5000);
    };
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<ToastMessage>).detail;
      show(detail);
    };
    window.addEventListener("fimo:toast", onToast);
    if (new URLSearchParams(window.location.search).has("ok")) show({ title: "Tindakan berhasil", message: "Perubahan berhasil disimpan." });
    return () => window.removeEventListener("fimo:toast", onToast);
  }, [dismiss]);

  return (
    <div className="fimo-toast-stack" role="region" aria-label="Notifikasi tindakan" aria-live="polite" aria-relevant="additions">
      {items.map((item) => {
        const Icon = ICONS[item.kind ?? "success"];
        return (
          <div className="fimo-toast" data-kind={item.kind} key={item.id} role={item.kind === "error" ? "alert" : "status"}>
            <Icon size={19} aria-hidden="true" />
            <span className="fimo-toast-copy"><strong>{item.title}</strong>{item.message && <span>{item.message}</span>}</span>
            <button type="button" aria-label="Tutup notifikasi" onClick={() => dismiss(item.id)}><X size={16} /></button>
          </div>
        );
      })}
    </div>
  );
}
