import Link from "next/link";
import type { ReactNode } from "react";
import type { DataTableColumn, TableQueryState } from "./types";
import { tableHref } from "./types";

/**
 * Tabel data server-rendered: header lengket, kolom sortable via link URL,
 * status aria-sort, sel data-col untuk toggle visibilitas kolom, dan
 * data-label untuk tampilan kartu mobile (.mtable).
 * Seleksi baris bersifat opsional: checkbox dirender server, state-nya
 * dikelola island klien BulkSelection (aksi aman saja).
 */
export function DataTable<Row>({
  id,
  columns,
  rows,
  rowKey,
  basePath,
  params,
  state,
  selectable,
  copyKey,
  emptyState,
  expandedRow,
}: {
  id: string;
  columns: DataTableColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  basePath: string;
  params: Record<string, string | undefined>;
  state: TableQueryState;
  selectable?: boolean;
  /** Nilai yang disalin tombol "Salin" pada bulk bar (mis. nomor klaim). */
  copyKey?: (row: Row) => string;
  emptyState?: ReactNode;
  expandedRow?: (row: Row) => ReactNode;
}) {
  const colCount = columns.length + (selectable ? 1 : 0);
  return (
    <div className="table-scroll">
      <table className="mtable dt-table" id={id}>
        <thead>
          <tr>
            {selectable && (
              <th className="dt-check-cell" scope="col">
                <label className="page-selection">
                  <input type="checkbox" className="dt-check-all" aria-label="Pilih semua baris di halaman ini" />
                  <span>Semua</span>
                </label>
              </th>
            )}
            {columns.map((col) => {
              const active = state.sort === col.key;
              const nextDir = active && state.dir === "asc" ? "desc" : "asc";
              return (
                <th
                  key={col.key}
                  scope="col"
                  data-col={col.key}
                  className={col.align === "right" ? "dt-num" : col.align === "center" ? "dt-center" : undefined}
                  aria-sort={active ? (state.dir === "asc" ? "ascending" : "descending") : undefined}
                >
                  {col.sortable ? (
                    <Link
                      className="dt-sort-link"
                      href={tableHref(basePath, params, { sort: col.key, dir: nextDir, page: 1 })}
                      aria-label={`Urutkan berdasarkan ${col.header}`}
                    >
                      {col.header}
                      <span aria-hidden="true" className="dt-sort-arrow">{active ? (state.dir === "asc" ? "▲" : "▼") : "⇅"}</span>
                    </Link>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const key = rowKey(row);
            const expanded = expandedRow?.(row);
            return [
              <tr key={key} className={expanded ? "dt-row has-expand" : "dt-row"}>
                {selectable && (
                  <td className="dt-check-cell">
                    <input
                      type="checkbox"
                      className="dt-row-check"
                      value={key}
                      data-copy={copyKey ? copyKey(row) : key}
                      aria-label={`Pilih baris ${copyKey ? copyKey(row) : key}`}
                    />
                  </td>
                )}
                {columns.map((col, i) => (
                  <td
                    key={col.key}
                    data-col={col.key}
                    data-label={col.mobileLabel ?? col.header}
                    className={[
                      col.align === "right" ? "dt-num" : col.align === "center" ? "dt-center" : "",
                      col.main || (i === 0 && !columns.some((c) => c.main)) ? "m-main" : "",
                    ].join(" ").trim() || undefined}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>,
              expanded ? (
                <tr key={`${key}-exp`} className="dt-expanded-row">
                  <td colSpan={colCount}>{expanded}</td>
                </tr>
              ) : null,
            ];
          })}
          {rows.length === 0 && (
            <tr className="m-empty">
              <td colSpan={colCount}>
                <div className="dt-empty">{emptyState ?? "Tidak ada data pada filter ini."}</div>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
