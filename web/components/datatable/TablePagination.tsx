import Link from "next/link";
import { PER_PAGE_OPTIONS, tableHref, type TableQueryState } from "./types";

/** Pagination server-side berbasis link URL — filter & sort tidak hilang saat berpindah halaman. */
export function TablePagination({
  basePath,
  params,
  state,
  total,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  state: TableQueryState;
  total: number;
}) {
  const maxPage = Math.max(1, Math.ceil(total / state.per));
  const from = total === 0 ? 0 : (state.page - 1) * state.per + 1;
  const to = Math.min(total, state.page * state.per);
  const pages: (number | "…")[] = [];
  for (let p = 1; p <= maxPage; p++) {
    if (maxPage > 7 && p > 2 && p < maxPage - 1 && Math.abs(p - state.page) > 1) {
      if (pages[pages.length - 1] !== "…") pages.push("…");
    } else pages.push(p);
  }
  return (
    <div className="dt-foot">
      <span className="dt-range" role="status">
        {total === 0 ? "0 data" : `Menampilkan ${from}–${to} dari ${total} data`}
      </span>
      <span className="dt-foot-spacer" />
      <span className="dt-per">
        <span aria-hidden="true">Baris:</span>
        {PER_PAGE_OPTIONS.map((n) => (
          <Link
            key={n}
            className={`dt-per-link${n === state.per ? " is-active" : ""}`}
            href={tableHref(basePath, params, { per: n, page: 1 })}
            aria-label={`${n} baris per halaman`}
            aria-current={n === state.per ? "true" : undefined}
          >
            {n}
          </Link>
        ))}
      </span>
      <nav className="dt-pages" aria-label="Halaman">
        {state.page > 1 ? (
          <Link className="dt-page-link" href={tableHref(basePath, params, { page: state.page - 1 })}>‹ Prev</Link>
        ) : (
          <span className="dt-page-link is-disabled" aria-disabled="true">‹ Prev</span>
        )}
        {pages.map((p, i) =>
          p === "…" ? (
            <span key={`gap-${i}`} className="dt-page-gap">…</span>
          ) : (
            <Link
              key={p}
              className={`dt-page-link${p === state.page ? " is-active" : ""}`}
              href={tableHref(basePath, params, { page: p })}
              aria-current={p === state.page ? "page" : undefined}
            >
              {p}
            </Link>
          ),
        )}
        {state.page < maxPage ? (
          <Link className="dt-page-link" href={tableHref(basePath, params, { page: state.page + 1 })}>Next ›</Link>
        ) : (
          <span className="dt-page-link is-disabled" aria-disabled="true">Next ›</span>
        )}
      </nav>
    </div>
  );
}
