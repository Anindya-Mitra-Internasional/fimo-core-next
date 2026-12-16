"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Semua panel yang dipasang saat dibuka memakai top layer browser.
 * Popup penolakan akses tetap bisa muncul di atasnya tanpa melepas formulir. */
export default function DialogLayer({ children, label, className, dismiss, alert, outside }: {
  children: ReactNode;
  label: string;
  className: string;
  dismiss: () => void;
  alert?: boolean;
  outside?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className={`dialog-layer ${className}`} aria-label={label}
    aria-modal="true" role={alert ? "alertdialog" : undefined}
    onCancel={event => { event.preventDefault(); dismiss(); }}
    onClick={event => { if (outside && event.target === event.currentTarget) dismiss(); }}>
    {children}
  </dialog>;
}
