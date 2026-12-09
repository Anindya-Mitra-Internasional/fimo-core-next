"use client";

import { useEffect, useRef, useState } from "react";
import { Copy, Download, X } from "lucide-react";
import { showToast } from "@/components/ToastStack";

/**
 * Bar aksi massal untuk DataTable server-rendered. Checkbox dirender
 * server (kelas .dt-row-check / .dt-check-all di dalam tabel #tableId);
 * island ini menghitung pilihan dan menyediakan AKSI AMAN saja:
 * salin nilai kunci dan ekspor CSV baris terpilih. Aksi yang mengubah
 * data tetap lewat workflow resmi masing-masing modul.
 */
export function BulkSelection({ tableId, copyLabel = "Salin kunci" }: { tableId: string; copyLabel?: string }) {
  const [count, setCount] = useState(0);
  const [note, setNote] = useState("");
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const table = document.getElementById(tableId);
    if (!table) return;
    const checks = () => [...table.querySelectorAll<HTMLInputElement>(".dt-row-check")];
    const recount = () => {
      const all = checks();
      setCount(all.filter((c) => c.checked).length);
      all.forEach((c) => c.closest("tr")?.classList.toggle("is-selected", c.checked));
      const allBox = table.querySelector<HTMLInputElement>(".dt-check-all");
      if (allBox) allBox.checked = all.length > 0 && all.every((c) => c.checked);
    };
    const onChange = (e: Event) => {
      const t = e.target as HTMLInputElement;
      if (t.classList.contains("dt-check-all")) checks().forEach((c) => { c.checked = t.checked; });
      recount();
    };
    table.addEventListener("change", onChange);
    const observer = new MutationObserver(() => recount());
    const tbody = table.querySelector("tbody");
    if (tbody) observer.observe(tbody, { childList: true });
    recount();
    return () => { table.removeEventListener("change", onChange); observer.disconnect(); };
  }, [tableId]);

  const selectedBoxes = () => {
    const table = document.getElementById(tableId);
    return table ? [...table.querySelectorAll<HTMLInputElement>(".dt-row-check")].filter((c) => c.checked) : [];
  };

  const copyValues = async () => {
    const values = selectedBoxes().map((c) => c.dataset.copy ?? c.value);
    try {
      await navigator.clipboard.writeText(values.join("\n"));
      setNote(`${values.length} nilai tersalin.`);
      showToast({ title: "Berhasil disalin", message: `${values.length} nilai tersalin ke clipboard.` });
    } catch {
      setNote("Gagal menyalin — clipboard tidak tersedia.");
      showToast({ title: "Gagal menyalin", message: "Clipboard tidak tersedia.", kind: "error" });
    }
  };

  const exportCsv = () => {
    const table = document.getElementById(tableId);
    if (!table) return;
    const headers = [...table.querySelectorAll<HTMLElement>("thead th[data-col]")].map((th) => th.textContent?.trim() ?? "");
    const lines = [headers.join(";")];
    selectedBoxes().forEach((box) => {
      const tr = box.closest("tr");
      if (!tr) return;
      const cells = [...tr.querySelectorAll<HTMLElement>("td[data-col]")].map((td) => `"${(td.textContent ?? "").trim().replaceAll('"', '""')}"`);
      lines.push(cells.join(";"));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fimo-tabel-terpilih.csv";
    a.click();
    URL.revokeObjectURL(url);
    setNote(`${lines.length - 1} baris diekspor.`);
    showToast({ title: "Ekspor selesai", message: `${lines.length - 1} baris diunduh.` });
  };

  const clear = () => {
    selectedBoxes().forEach((c) => { c.checked = false; c.closest("tr")?.classList.remove("is-selected"); });
    const table = document.getElementById(tableId);
    const allBox = table?.querySelector<HTMLInputElement>(".dt-check-all");
    if (allBox) allBox.checked = false;
    setCount(0);
  };

  if (count === 0) return null;
  return (
    <div className="dt-bulkbar" ref={barRef} role="region" aria-label="Aksi massal">
      <strong>{count} baris terpilih</strong>
      <button type="button" className="btn secondary dt-tool-btn" onClick={copyValues}>
        <Copy size={14} aria-hidden="true" /> {copyLabel}
      </button>
      <button type="button" className="btn secondary dt-tool-btn" onClick={exportCsv}>
        <Download size={14} aria-hidden="true" /> Ekspor CSV
      </button>
      {note && <span className="dt-bulk-note" role="status">{note}</span>}
      <span className="dt-toolbar-spacer" />
      <button type="button" className="btn secondary dt-tool-btn" onClick={clear}>
        <X size={14} aria-hidden="true" /> Bersihkan
      </button>
    </div>
  );
}
