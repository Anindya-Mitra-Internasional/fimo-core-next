"use client";

import { useState } from "react";
import { showToast } from "@/components/ToastStack";
import Link from "next/link";

/**
 * Kanban generik (Irisan 5, rombak v3) — dipakai Branding & Klaim.
 * Pola anti-gagal Codex #1: kartu yang dipindah menampilkan "Menyimpan…"
 * dan dikunci selama menyimpan; bila server menolak, kartu KEMBALI ke
 * kolom asal + alasan tampil di banner (role=alert). Tidak ada sukses
 * diam-diam: yang tampil selalu sama dengan yang tersimpan di server.
 * Drag-and-drop (HTML5, tanpa dependensi) untuk desktop; aksi "Pindah
 * ke…" (select native) untuk HP & keyboard — keduanya memanggil onMove
 * yang sama. Transisi yang butuh catatan membuka dialog dulu.
 */

export interface KanbanCardItem {
  id: string;
  title: string;
  subtitle?: string;
  meta?: string;
  /** Baris tambahan di bawah meta (mis. rincian status per bus di kartu grup). */
  detail?: string;
  href: string;
  statusKey: string;
  groupKey?: string;
  groupLabel?: string;
  /** Hitungan status efektif — dipakai pemindah grup untuk menyegarkan
   *  rincian kartu sesudah pindah (v2.9.4). */
  statusCounts?: Record<string, number>;
}

export interface KanbanColumnDef {
  key: string;
  label: string;
  color: string;
}

export interface KanbanTarget {
  key: string;
  label: string;
  /** Bila true, pindah meminta catatan dulu (mis. Minta Revisi klaim). */
  needsNote?: boolean;
  noteLabel?: string;
}

export interface KanbanMoveResult {
  ok: boolean;
  error?: string;
  /** Bila ada, digabung ke kartu yang dipindah sesudah server mengonfirmasi
   *  (mis. rincian baru kartu grup sesudah pindah bulk, v2.9.4). */
  updatedItem?: Partial<KanbanCardItem>;
}

interface KanbanProps {
  columns: KanbanColumnDef[];
  items: KanbanCardItem[];
  /** Tahap tujuan yang sah untuk satu kartu (status + hak akun). Kosong = tak bisa pindah. */
  targetsFor: (item: KanbanCardItem) => KanbanTarget[];
  /** Pindah via API yang sudah ada; kembalikan {ok} / {ok:false, error}. */
  onMove: (itemId: string, targetKey: string, note?: string) => Promise<KanbanMoveResult>;
  canMove: boolean;
  groupItems?: boolean;
}

export default function Kanban({ columns, items: initialItems, targetsFor, onMove, canMove, groupItems = false }: KanbanProps) {
  const [items, setItems] = useState(initialItems);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingMove, setPendingMove] = useState<{ item: KanbanCardItem; target: KanbanTarget } | null>(null);
  const [note, setNote] = useState("");

  const colOf = (key: string) => columns.find((c) => c.key === key);
  const knownKeys = new Set(columns.map((c) => c.key));
  const stray = items.filter((i) => !knownKeys.has(i.statusKey));

  async function doMove(item: KanbanCardItem, target: KanbanTarget, noteText?: string) {
    if (savingId) return;
    setError(null);
    setSavingId(item.id);
    try {
      const res = await onMove(item.id, target.key, noteText);
      if (!res.ok) throw new Error(res.error || "Server menolak perpindahan.");
      setItems((cur) =>
        cur.map((x) =>
          x.id === item.id ? { ...x, statusKey: target.key, ...(res.updatedItem ?? {}) } : x,
        ),
      );
      showToast({ title: "Status berhasil dipindahkan", message: `${item.title} · ${colOf(target.key)?.label ?? target.key}` });
    } catch (err) {
      // Status lokal tidak pernah berubah sebelum server mengonfirmasi.
      setError(`Gagal memindahkan “${item.title}” ke ${colOf(target.key)?.label ?? target.key}: ${err instanceof Error ? err.message : "Server menolak perpindahan."} Kartu dikembalikan ke kolom asal.`);
      showToast({ title: "Status tidak berubah", message: err instanceof Error ? err.message : "Server menolak perpindahan.", kind: "error" });
    } finally {
      setSavingId(null);
    }
  }

  function requestMove(item: KanbanCardItem, targetKey: string) {
    const target = targetsFor(item).find((t) => t.key === targetKey);
    if (!target || savingId) return;
    if (target.needsNote) {
      setNote("");
      setPendingMove({ item, target });
      return;
    }
    void doMove(item, target);
  }

  function confirmPendingMove() {
    if (!pendingMove) return;
    if (pendingMove.target.needsNote && !note.trim()) return;
    const { item, target } = pendingMove;
    setPendingMove(null);
    void doMove(item, target, note.trim());
  }

  const allColumns = stray.length > 0
    ? [...columns, { key: "__lainnya__", label: "Lainnya", color: "#64748b" }]
    : columns;
  const itemsIn = (key: string) =>
    key === "__lainnya__" ? stray : items.filter((i) => i.statusKey === key);
  const groupedItems = (columnItems: KanbanCardItem[]) => {
    if (!groupItems) return [{ key: "", label: "", items: columnItems }];
    const groups = new Map<string, { key: string; label: string; items: KanbanCardItem[] }>();
    for (const item of columnItems) {
      const key = item.groupKey || `booking:${item.id}`;
      const group = groups.get(key) ?? { key, label: item.groupLabel || "Tanpa nomor referensi", items: [] };
      group.items.push(item);
      groups.set(key, group);
    }
    return [...groups.values()];
  };

  return (
    <div>
      {error && (
        <div className="kanban-error" role="alert">
          {error}
        </div>
      )}
      <div className="kanban" tabIndex={0} role="region" aria-label="Kanban">
        {allColumns.map((col) => {
          const colItems = itemsIn(col.key);
          return (
            <section
              key={col.key}
              className={`kanban-col${dragOverCol === col.key ? " kanban-col-dragover" : ""}`}
              data-column={col.key}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                setDragOverCol(col.key);
              }}
              onDragLeave={() => setDragOverCol((c) => (c === col.key ? null : c))}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverCol(null);
                if (!dragId) return;
                const item = items.find((x) => x.id === dragId);
                setDragId(null);
                if (!item || item.statusKey === col.key) return;
                requestMove(item, col.key);
              }}
            >
              <header className="kanban-col-head">
                <i className="kanban-dot" style={{ background: col.color }} />
                <h3>{col.label}</h3>
                <span className="kanban-count">{colItems.length}</span>
              </header>
              <div className="kanban-cards">
                {colItems.length === 0 && <p className="kanban-empty">Belum ada item di tahap ini.</p>}
                {groupedItems(colItems).map((group) => (
                  <div className={groupItems ? "kanban-group" : undefined} key={group.key || col.key}>
                    {groupItems && <h4 className="kanban-group-head">{group.label}<span>{group.items.length} bus</span></h4>}
                    {group.items.map((item) => {
                  const targets = canMove ? targetsFor(item) : [];
                  const saving = savingId === item.id;
                  const draggable = targets.length > 0 && !saving;
                  return (
                    <article
                      key={item.id}
                      className={`kanban-card${saving ? " kanban-card-saving" : ""}${dragId === item.id ? " kanban-card-dragging" : ""}`}
                      data-card-id={item.id}
                      draggable={draggable}
                      aria-busy={saving}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", item.id);
                        e.dataTransfer.effectAllowed = "move";
                        setDragId(item.id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setDragOverCol(null);
                      }}
                    >
                      <Link href={item.href} className="kanban-title">
                        <strong>{item.title}</strong>
                      </Link>
                      {item.subtitle && <div className="kanban-sub">{item.subtitle}</div>}
                      {item.meta && <div className="kanban-meta">{item.meta}</div>}
                      {item.detail && <div className="kanban-detail">{item.detail}</div>}
                      {saving && (
                        <div className="kanban-saving" role="status">
                          Menyimpan…
                        </div>
                      )}
                      {canMove && targets.length > 0 && (
                        <label className="kanban-move">
                          <span className="kanban-move-label">Pindah ke…</span>
                          <select
                            aria-label={`Pindah ${item.title} ke tahap lain`}
                            value=""
                            disabled={saving}
                            onChange={(e) => {
                              if (e.target.value) requestMove(item, e.target.value);
                            }}
                          >
                            <option value="">Pindah ke…</option>
                            {targets.map((t) => (
                              <option key={t.key} value={t.key}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {canMove && targets.length === 0 && !saving && (
                        <div className="kanban-locked">Tidak ada tahap tujuan yang sah dari sini.</div>
                      )}
                    </article>
                  );
                    })}
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {pendingMove && (
        <div className="kanban-modal-backdrop" role="presentation" onClick={() => setPendingMove(null)}>
          <div
            className="kanban-modal"
            role="dialog"
            aria-modal="true"
            aria-label={`Catatan untuk ${pendingMove.target.label}`}
            onClick={(e) => e.stopPropagation()}
          >
            <h3>{pendingMove.target.label}</h3>
            <p>
              Memindahkan “{pendingMove.item.title}” ke {colOf(pendingMove.target.key)?.label ?? pendingMove.target.key}.
            </p>
            <label>
              {pendingMove.target.noteLabel ?? "Catatan (wajib)"}
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                placeholder="Tulis alasan / catatan untuk jejak audit…"
                autoFocus
              />
            </label>
            <div className="kanban-modal-actions">
              <button type="button" className="btn ghost" onClick={() => setPendingMove(null)}>
                Batal
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={!note.trim()}
                onClick={confirmPendingMove}
              >
                Pindahkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
