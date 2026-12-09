const FORMATS = [
  ["pdf", "PDF"],
  ["xlsx", "XLSX"],
  ["csv", "CSV"],
] as const;

export function ReportExportMenu({ href }: { href: string }) {
  return (
    <details className="report-export">
      <summary className="btn primary small">Export</summary>
      <div className="report-export-menu">
        {FORMATS.map(([format, label]) => (
          <a key={format} href={`${href}${href.includes("?") ? "&" : "?"}format=${format}`} download>
            Unduh {label}
          </a>
        ))}
      </div>
    </details>
  );
}
