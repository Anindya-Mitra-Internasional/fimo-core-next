// Komponen dashboard bersama untuk Dashboard Utama, Overview Branding, dan
// Overview Klaim. Pola desain diadaptasi dari Tabler (MIT License,
// https://github.com/tabler/tabler) — grid 12 kolom, kartu KPI, kartu grafik,
// donut + legenda, tabel aktivitas — dan dari dashboard legacy Branding v2.0
// (KPI ringkas horizontal ber-chip ikon berwarna, grafik animasi ease-out
// ±820 ms, gridline + label sumbu). Diimplementasikan ulang native dengan CSS
// vanilla + SVG React; tanpa dependensi baru, tanpa menyalin kode/aset.
import { useId, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowDownLeft, ArrowUpRight, Plus } from "lucide-react";
import CountUp, { type CountFormat } from "./CountUp";

export const TONES: Record<string, string> = {
  green: "#177245",
  blue: "#2563eb",
  amber: "#d97706",
  violet: "#7c3aed",
  teal: "#0e9594",
  red: "#dc2626",
  slate: "#64748b",
};

export function DashCard({
  title,
  sub,
  subtitle,
  action,
  span = 6,
  children,
}: {
  title: string;
  sub?: string;
  subtitle?: string;
  action?: ReactNode;
  span?: 3 | 4 | 5 | 6 | 8 | 12;
  children: ReactNode;
}) {
  const text = sub ?? subtitle;
  return (
    <section className={`dash-card span-${span}`}>
      <div className="dash-card-head">
        <div>
          <h3>{title}</h3>
          {text && <p>{text}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Sparkline({
  points,
  color = "#177245",
  width = 84,
  height = 26,
}: {
  points: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  if (points.length < 2) return null;
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const range = max - min || 1;
  const stepX = width / (points.length - 1);
  const coords = points.map((p, i) => [i * stepX, height - 3 - ((p - min) / range) * (height - 6)] as const);
  const line = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `0,${height} ${line} ${width},${height}`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={`Tren mini ${points.map((point) => point.toLocaleString("id-ID")).join(", ")}`} className="spark sparkline">
      <line x1="0" y1={height - 1} x2={width} y2={height - 1} className="spark-baseline" />
      <polygon points={area} fill={color} opacity={0.1} className="spark-area" />
      <polyline points={line} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="spark-line" />
      {coords.map(([x, y], index) => <circle key={index} cx={x} cy={y} r={index === coords.length - 1 ? 3.1 : 1.8} fill="var(--surface)" stroke={color} strokeWidth={index === coords.length - 1 ? 2 : 1.4}><title>{`Periode ${index + 1}: ${points[index]?.toLocaleString("id-ID") ?? 0}`}</title></circle>)}
    </svg>
  );
}

export function SparkBars({
  points,
  color = "#177245",
  width = 76,
  height = 30,
}: {
  points: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  if (points.length < 2) return null;
  const max = Math.max(...points, 1);
  const n = points.length;
  const gap = 3;
  const bw = Math.max(3, (width - gap * (n - 1)) / n);
  return (
    <svg width={width} height={height} aria-hidden="true" className="spark-bars">
      {points.map((p, i) => {
        const h = Math.max((p / max) * (height - 2), p > 0 ? 2.5 : 0);
        return (
          <rect
            key={i}
            x={i * (bw + gap)}
            y={height - h}
            width={bw}
            height={h}
            rx={1.5}
            fill={color}
            opacity={0.45 + (0.55 * i) / (n - 1)}
            className="spark-bar"
            style={{ animationDelay: `${i * 60}ms` } as CSSProperties}
          />
        );
      })}
    </svg>
  );
}

export interface KpiDelta {
  /** Persen perubahan vs periode sebelumnya; null = tidak ada pembanding
   *  (periode sebelumnya 0, nilai sekarang > 0). */
  pct: number | null;
  label: string;
}

export function KpiCard({
  icon: Icon,
  label,
  value,
  num,
  numFormat = "int",
  note,
  spark,
  sparkKind = "line",
  delta,
  tone = "green",
  delay = 0,
  span,
  href,
}: {
  icon: LucideIcon;
  label: string;
  value?: ReactNode;
  num?: number;
  numFormat?: CountFormat;
  note?: string;
  spark?: number[];
  /** "line" = sparkline garis (dipakai overview); "bars" = mini bar chart
   *  ala kartu KPI Velora (dipakai Dashboard Utama). */
  sparkKind?: "line" | "bars";
  /** Pil perubahan vs periode sebelumnya (dipakai Dashboard Utama). */
  delta?: KpiDelta | null;
  tone?: keyof typeof TONES;
  delay?: number;
  span?: 3 | 4 | 5 | 6 | 8 | 12;
  /** Bila diisi, kartu menjadi tautan ke daftar berfilter (Irisan 1:
   *  angka KPI harus bisa ditelusuri ke daftar tujuannya). */
  href?: string;
}) {
  const color = TONES[tone] ?? TONES.green;
  const spanClass = span ? ` span-${span}` : "";
  const style = { "--tone": color, animationDelay: `${delay}s` } as CSSProperties;
  const inner = (
    <>
      <div className="kpi-ic">
        <Icon size={17} />
      </div>
      <div className="dkpi-main">
        <div className="kpi-label">{label}</div>
        <div className="kpi-value">
          {num !== undefined ? <CountUp end={num} format={numFormat} /> : value}
        </div>
        {note && <div className="kpi-note">{note}</div>}
      </div>
      {delta && (
        <span
          className={`kpi-delta ${delta.pct === null ? "new" : delta.pct > 0 ? "up" : delta.pct < 0 ? "down" : "flat"}`}
          title={delta.label}
        >
          {delta.pct === null ? (
            <>Baru</>
          ) : delta.pct > 0 ? (
            <><ArrowUpRight size={12} />+{delta.pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%</>
          ) : delta.pct < 0 ? (
            <><ArrowDownLeft size={12} />{delta.pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%</>
          ) : (
            <>0%</>
          )}
        </span>
      )}
      {spark && <div className="dkpi-spark" aria-label="Grafik tren mini">{sparkKind === "bars" ? <SparkBars points={spark} color={color} /> : <Sparkline points={spark} color={color} width={168} height={42} />}</div>}
      {href && (
        <span className="kpi-go" aria-hidden="true">
          <ArrowUpRight size={15} />
        </span>
      )}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={`kpi-link${spanClass}`} aria-label={`${label} — lihat daftar`}>
        <article className="kpi dkpi pop" style={style}>
          {inner}
        </article>
      </Link>
    );
  }
  return (
    <article className={`kpi dkpi pop${spanClass}`} style={style}>
      {inner}
    </article>
  );
}

export interface BarSeries {
  name: string;
  color: string;
  values: number[];
  displays?: string[];
}

function barPath(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, w / 2, h);
  return `M ${x} ${y + h} L ${x} ${y + rr} Q ${x} ${y} ${x + rr} ${y} L ${x + w - rr} ${y} Q ${x + w} ${y} ${x + w} ${y + rr} L ${x + w} ${y + h} Z`;
}

export function BarChart({
  labels,
  series,
  height = 176,
  formatTick,
}: {
  labels: string[];
  series: BarSeries[];
  height?: number;
  formatTick?: (n: number) => string;
}) {
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const W = 640;
  const H = height;
  const padL = 40;
  const padR = 8;
  const padT = 18;
  const padB = 20;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxV = Math.max(4, ...series.flatMap((s) => s.values));
  const slot = plotW / Math.max(labels.length, 1);
  const groupW = Math.min(slot * 0.6, series.length * 38 + (series.length - 1) * 5);
  const barW = series.length ? groupW / series.length - (series.length > 1 ? 4 : 0) : groupW;
  const ticks = [0, 1, 2, 3, 4].map((i) => (maxV / 4) * i);
  const fmt = formatTick ?? ((n: number) => `${Math.round(n)}`);
  return (
    <div>
      {series.length > 1 && (
        <div className="chart-legend">
          {series.map((s) => (
            <span key={s.name}>
              <i style={{ background: s.color }} /> {s.name}
            </span>
          ))}
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img">
        <defs>
          {series.map((s, si) => (
            <linearGradient key={si} id={`bg${rawId}-${si}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0.55} />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t, i) => {
          const y = padT + plotH - (t / maxV) * plotH;
          return (
            <g key={i}>
              <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="var(--border)" strokeWidth={i === 0 ? 1.2 : 0.7} />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize={8.5} fill="var(--muted)">
                {fmt(t)}
              </text>
            </g>
          );
        })}
        {labels.map((lab, i) => {
          const gx = padL + i * slot + (slot - groupW) / 2;
          return (
            <g key={i}>
              {series.map((s, si) => {
                const v = s.values[i] ?? 0;
                const h = Math.max((v / maxV) * plotH, v > 0 ? 3 : 0);
                const x = gx + si * (barW + 4);
                const y = padT + plotH - h;
                return (
                  <g key={si}>
                    {h > 0 && (
                      <path
                        d={barPath(x, y, barW, h, 3.5)}
                        fill={`url(#bg${rawId}-${si})`}
                        className="bar-grow"
                        style={{ animationDelay: `${i * 65 + si * 45}ms` } as CSSProperties}
                      >
                        <title>{`${s.name} — ${lab}: ${s.displays?.[i] ?? v}`}</title>
                      </path>
                    )}
                    {s.displays?.[i] && v > 0 && (
                      <text
                        x={x + barW / 2}
                        y={y - 4}
                        textAnchor="middle"
                        fontSize={8.5}
                        fontWeight={600}
                        fill="var(--muted)"
                        className="bar-val"
                        style={{ animationDelay: `${i * 65 + si * 45 + 250}ms` } as CSSProperties}
                      >
                        {s.displays[i]}
                      </text>
                    )}
                  </g>
                );
              })}
              <text x={padL + i * slot + slot / 2} y={H - 5} textAnchor="middle" fontSize={9} fill="var(--muted)">
                {lab}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export function Donut({
  data,
  centerValue,
  centerLabel,
  size = 148,
}: {
  data: DonutSegment[];
  centerValue: string;
  centerLabel: string;
  size?: number;
}) {
  const segments = data;
  const total = segments.reduce((a, s) => a + s.value, 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  let acc = 0;
  const parts = segments
    .filter((s) => s.value > 0)
    .map((s, idx) => {
      const frac = total > 0 ? s.value / total : 0;
      const dash = Math.max(frac * C - 2.5, 0.1);
      const offset = -acc * C;
      acc += frac;
      return { ...s, frac, dash, offset, idx };
    });
  return (
    <div className="donut-wrap">
      <svg width={size} height={size} viewBox="0 0 120 120" role="img" className="donut-svg">
        <circle cx={60} cy={60} r={R} fill="none" stroke="var(--border)" strokeWidth={13} opacity={0.45} />
        {parts.map((p) => (
          <circle
            key={p.label}
            cx={60}
            cy={60}
            r={R}
            fill="none"
            stroke={p.color}
            strokeWidth={13}
            strokeDasharray={`${p.dash} ${C - p.dash}`}
            strokeDashoffset={p.offset}
            transform="rotate(-90 60 60)"
            className="donut-seg"
            style={{ "--dc": C, "--do": p.offset, animationDelay: `${p.idx * 110}ms` } as CSSProperties}
          >
            <title>{`${p.label}: ${p.value} (${Math.round(p.frac * 100)}%)`}</title>
          </circle>
        ))}
        <text x={60} y={59} textAnchor="middle" fontSize={19} fontWeight={700} fill="var(--text)">
          {centerValue}
        </text>
        <text x={60} y={74} textAnchor="middle" fontSize={8.5} fill="var(--muted)">
          {centerLabel}
        </text>
      </svg>
      <ul className="legend">
        {segments.map((s) => (
          <li key={s.label}>
            <i style={{ background: s.color }} />
            <span>{s.label}</span>
            <b>
              {s.value} · {total > 0 ? Math.round((s.value / total) * 100) : 0}%
            </b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EmptyNote({ text }: { text: string }) {
  return <p className="muted dash-empty">{text}</p>;
}

export interface PipelineStage {
  label: string;
  count: number;
  value: number;
  color: string;
}

// Format rupiah ringkas — diekspor agar page.tsx (server component) bisa
// memakai format yang sama tanpa mengimpor dari modul client. Perilakunya
// sama dengan formatCount "rpCompact" di CountUp.tsx.
export function formatRpCompact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e9) return `Rp ${(n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`;
  if (abs >= 1e6) return `Rp ${(n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  if (abs >= 1e3) return `Rp ${(n / 1e3).toLocaleString("id-ID", { maximumFractionDigits: 1 })} rb`;
  return `Rp ${Math.round(n)}`;
}

// Panel "pipeline per tahap" ala dashboard CRM: satu baris per tahap dengan
// jumlah item, nilai uang (format ringkas), dan bilah proporsi terhadap
// tahap terbesar. Murni tampilan — data dihitung pemanggil.
export function StagePipeline({ stages }: { stages: PipelineStage[] }) {
  const byValue = stages.some((s) => s.value > 0);
  const max = Math.max(1, ...stages.map((s) => (byValue ? s.value : s.count)));
  return (
    <div className="pipe">
      {stages.map((s, i) => {
        const base = byValue ? s.value : s.count;
        const pct = Math.max(base > 0 ? 4 : 0, Math.round((base / max) * 100));
        return (
          <div className="pipe-row" key={s.label}>
            <div className="pipe-top">
              <b>{s.label}</b>
              <span className="pipe-count">{s.count} item</span>
              <span className="pipe-val">{s.value > 0 ? formatRpCompact(s.value) : "—"}</span>
            </div>
            <div className="pipe-track">
              <div
                className="pipe-fill"
                style={{ width: `${pct}%`, background: s.color, animationDelay: `${i * 90}ms` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export const BRANDING_STATUS_COLORS: Record<string, string> = {
  BOOKING: "#d97706",
  PROSES: "#2563eb",
  BERJALAN: "#177245",
  SELESAI: "#64748b",
};

export const CLAIM_STATUS_COLORS: Record<string, string> = {
  DRAFT: "#64748b",
  SUBMITTED: "#2563eb",
  IN_REVIEW: "#d97706",
  REVISION_REQUIRED: "#dc2626",
  APPROVED: "#177245",
  REJECTED: "#7c3aed",
  COMPLETED: "#0e9594",
};

/* ---------- Velora: gauge radial bersegmen + pipeline bento ----------
   Dipakai Dashboard Utama (rombak Velora, 1 Des 2026). Murni SVG/JSX —
   tanpa hook, jadi aman dipakai server component. */

// Gauge okupansi ala kartu "Occupancy" referensi: busur 270° dari
// segmen-segmen kecil membulat; segmen terisi mengikuti value (0–100),
// makin ke ujung makin pekat. Warna segmen dari --gauge-on (token tema).
export interface GaugeLegendItem {
  label: string;
  value: string | number;
  color: string;
}

export function RadialGauge({
  value,
  centerLabel,
  legend,
}: {
  value: number;
  centerLabel: string;
  legend: GaugeLegendItem[];
}) {
  // Half-gauge speedometer ala BoardUI (polish 1 Des 2026): busur 180°
  // bersegmen (24 segmen, kiri→kanan melewati atas), angka utama di tengah
  // mangkuk + tile pendamping di bawah. Sumber data & label sama seperti
  // gauge lama (okupansi %, Ter-booking/Tersedia/Booking aktif).
  const SEGMENTS = 24;
  const CX = 100;
  const CY = 104;
  const R = 76;
  const SWEEP = 180;
  const START = 180;
  const segAngle = SWEEP / SEGMENTS;
  const gap = 2;
  const clamped = Math.max(0, Math.min(100, value));
  const filled = Math.round((clamped / 100) * SEGMENTS);
  const pt = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return [CX + R * Math.cos(rad), CY - R * Math.sin(rad)] as const;
  };
  const segs = Array.from({ length: SEGMENTS }, (_, i) => {
    const a0 = START - i * segAngle;
    const a1 = a0 - (segAngle - gap);
    const [x0, y0] = pt(a0);
    const [x1, y1] = pt(a1);
    return {
      d: `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`,
      on: i < filled,
      opacity: 0.5 + (0.5 * i) / Math.max(SEGMENTS - 1, 1),
    };
  });
  return (
    <div className="gauge-wrap">
      <svg viewBox="0 0 200 118" className="gauge-svg" role="img" aria-label={`${centerLabel}: ${Math.round(clamped)}%`}>
        {segs.map((s, i) => (
          <path
            key={i}
            d={s.d}
            fill="none"
            stroke={s.on ? "var(--gauge-on)" : "var(--border)"}
            strokeWidth={9}
            strokeLinecap="round"
            opacity={s.on ? s.opacity : 1}
          />
        ))}
        <text x={CX} y={CY - 10} textAnchor="middle" fontSize={30} fontWeight={800} fill="var(--text)" className="gauge-value">
          {Math.round(clamped)}%
        </text>
        <text x={CX} y={CY + 8} textAnchor="middle" fontSize={10} fill="var(--muted)">
          {centerLabel}
        </text>
      </svg>
      <ul className="legend gauge-legend gauge-tiles">
        {legend.map((l) => (
          <li key={l.label}>
            <span>
              <i style={{ background: l.color }} />
              {l.label}
            </span>
            <b>{l.value}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Pipeline Branding versi bento ala kartu "Inpatients" referensi: angka
// besar booking aktif, bilah tersegmen per tahap, legenda jumlah + nilai,
// dan baris statistik bawah (baru 30 hari / selesai / net).
export interface PipelineBentoProps {
  stages: PipelineStage[];
  activeCount: number;
  baru30: number;
  selesai: number;
  net: number;
}

export function PipelineBento({ stages, activeCount, baru30, selesai, net }: PipelineBentoProps) {
  const total = stages.reduce((a, s) => a + s.count, 0);
  return (
    <div className="pipe-bento">
      <div className="pipe-bento-num">
        <strong>{activeCount.toLocaleString("id-ID")}</strong>
        <span>booking belum selesai</span>
      </div>
      <div
        className="pipe-segbar"
        role="img"
        aria-label={stages.map((s) => `${s.label}: ${s.count}`).join(", ")}
      >
        {total > 0 ? (
          stages.map((s) => (
            <span
              key={s.label}
              className="pipe-seg"
              style={{ flexGrow: Math.max(s.count, 0), flexBasis: 0, minWidth: s.count > 0 ? 6 : 0, background: s.color }}
              title={`${s.label}: ${s.count}`}
            />
          ))
        ) : (
          <span className="pipe-seg empty" />
        )}
      </div>
      <ul className="legend pipe-legend">
        {stages.map((s) => (
          <li key={s.label}>
            <i style={{ background: s.color }} />
            <span>{s.label}</span>
            <b>
              {s.count} · {s.value > 0 ? formatRpCompact(s.value) : "—"}
            </b>
          </li>
        ))}
      </ul>
      <div className="pipe-stats">
        <div>
          <span className="pipe-stat-ic in">
            <ArrowDownLeft size={14} />
          </span>
          <div>
            <b>{baru30.toLocaleString("id-ID")}</b>
            <span>Baru 30 hari</span>
          </div>
        </div>
        <div>
          <span className="pipe-stat-ic out">
            <ArrowUpRight size={14} />
          </span>
          <div>
            <b>{selesai.toLocaleString("id-ID")}</b>
            <span>Selesai</span>
          </div>
        </div>
        <div>
          <span className="pipe-stat-ic net">
            <Plus size={14} />
          </span>
          <div>
            <b>
              {net > 0 ? `+${net.toLocaleString("id-ID")}` : net.toLocaleString("id-ID")}
            </b>
            <span>Net</span>
          </div>
        </div>
      </div>
    </div>
  );
}
