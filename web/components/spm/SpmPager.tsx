"use client";

/** Pager klien bergaya enterprise untuk tabel-tabel SPM (state di komponen). */
export function SpmPager({
  page,
  per,
  total,
  onPage,
  onPer,
}: {
  page: number; // 1-based
  per: number;
  total: number;
  onPage: (page: number) => void;
  onPer: (per: number) => void;
}) {
  const maxPage = Math.max(1, Math.ceil(total / per));
  const from = total === 0 ? 0 : (page - 1) * per + 1;
  const to = Math.min(total, page * per);
  return (
    <div className="dt-foot">
      <span className="dt-range" role="status">
        {total === 0 ? "0 data" : `Menampilkan ${from}–${to} dari ${total} data`}
      </span>
      <span className="dt-foot-spacer" />
      <span className="dt-per">
        <span aria-hidden="true">Baris:</span>
        {[10, 25, 50, 100].map((n) => (
          <button
            key={n}
            type="button"
            className={`dt-per-link${n === per ? " is-active" : ""}`}
            onClick={() => { onPer(n); onPage(1); }}
            aria-current={n === per ? "true" : undefined}
          >
            {n}
          </button>
        ))}
      </span>
      <nav className="dt-pages" aria-label="Halaman">
        <button type="button" className="dt-page-link" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹ Prev</button>
        <span className="dt-page-link is-active" aria-current="page">{page}</span>
        <span className="muted">dari {maxPage}</span>
        <button type="button" className="dt-page-link" disabled={page >= maxPage} onClick={() => onPage(page + 1)}>Next ›</button>
      </nav>
    </div>
  );
}
