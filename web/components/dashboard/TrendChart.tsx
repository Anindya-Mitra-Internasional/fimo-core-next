// Grafik aktivitas Dashboard Utama versi Velora:
// TrendChart untuk Booking vs Klaim dan ModuleTrendChart untuk tren lintas
// modul. Data keduanya dihitung server (page.tsx), lalu dikirim sebagai props.
//
// Referensi: kartu "Admissions" Velora — angka besar + pil delta,
// legenda dua garis, garis halus dengan titik per periode, tooltip pil gelap.
"use client";

import { useState, type MouseEvent } from "react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";

export interface TrendRange {
  labels: string[];
  booking: number[];
  claim: number[];
  total: number;
  prevTotal: number;
  totalLabel: string;
  prevLabel: string;
}

export type TrendRangeKey = "day" | "week" | "month";

export interface ModuleTrendSeries {
  name: string;
  color: string;
  values: number[];
}

const RANGE_LABELS: { key: TrendRangeKey; label: string }[] = [
  { key: "day", label: "Hari" },
  { key: "week", label: "Minggu" },
  { key: "month", label: "Bulan" },
];

/** Catmull-Rom -> kurva bezier (garis halus ala referensi). */
function smoothPath(points: [number, number][]): string {
  if (points.length < 2) return "";
  let d = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(i - 1, 0)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(i + 2, points.length - 1)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

/** Panel eksekutif lintas modul dengan tooltip per bulan. */
export function ModuleTrendChart({ labels, series }: { labels: string[]; series: ModuleTrendSeries[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 230;
  const padL = 38;
  const padR = 12;
  const padT = 16;
  const padB = 27;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxV = Math.max(4, Math.ceil(Math.max(0, ...series.flatMap((item) => item.values)) / 4) * 4);
  const n = labels.length;
  const x = (i: number) => n <= 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW;
  const y = (v: number) => padT + plotH - (v / maxV) * plotH;
  const ticks = [0, 1, 2, 3, 4].map((i) => (maxV / 4) * i);
  const onMove = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const distance = Math.abs(x(i) - px);
      if (distance < bestD) {
        bestD = distance;
        best = i;
      }
    }
    setHover(best);
  };
  const hoverPct = hover !== null ? (x(hover) / W) * 100 : 0;
  const tipShift = hoverPct < 12 ? "0%" : hoverPct > 88 ? "-100%" : "-50%";

  return (
    <>
      <div className="chart-legend module-trend-legend" aria-label="Legenda tren aktivitas modul">
        {series.map((item) => (
          <span key={item.name}><i style={{ background: item.color }} />{item.name}</span>
        ))}
      </div>
      <div className="trend-chart-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="chart-svg trend-svg module-trend-svg"
          role="img"
          aria-label="Tren jumlah data dibuat per bulan untuk Branding, Klaim Subsidi, dan Denda SPM"
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
        >
          <title>Tren Aktivitas Modul — jumlah data dibuat per bulan</title>
          {ticks.map((tick, i) => {
            const yy = y(tick);
            return (
              <g key={i}>
                <line x1={padL} x2={W - padR} y1={yy} y2={yy} stroke="var(--border)" strokeWidth={i === 0 ? 1.2 : 0.7} />
                <text x={padL - 7} y={yy + 3} textAnchor="end" fontSize={9} fill="var(--muted)">{Math.round(tick)}</text>
              </g>
            );
          })}
          {hover !== null && (
            <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + plotH} stroke="var(--muted)" strokeWidth={1} strokeDasharray="3 3" opacity={0.5} />
          )}
          {series.map((item) => {
            const points = item.values.map((value, i) => [x(i), y(value)] as [number, number]);
            return (
              <g key={item.name}>
                <path d={smoothPath(points)} fill="none" stroke={item.color} strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" className="trend-line" />
                {points.map(([px, py], i) => (
                  <circle key={`${item.name}-${i}`} cx={px} cy={py} r={hover === i ? 5 : 3.5} fill={item.color} stroke="var(--surface)" strokeWidth={1.6}>
                    <title>{`${labels[i]} — ${item.name}: ${item.values[i]} data dibuat`}</title>
                  </circle>
                ))}
              </g>
            );
          })}
          {labels.map((label, i) => (
            <text key={`${label}-${i}`} x={x(i)} y={H - 6} textAnchor="middle" fontSize={9} fill="var(--muted)">{label}</text>
          ))}
        </svg>
        {hover !== null && (
          <div className="trend-tip module-trend-tip" style={{ left: `${hoverPct}%`, transform: `translateX(${tipShift})` }} role="status">
            <b>{labels[hover]}</b>
            {series.map((item) => <span key={item.name}>{item.name}: {item.values[hover] ?? 0}</span>)}
          </div>
        )}
      </div>
    </>
  );
}

export function TrendChart({
  ranges,
  span = 5,
}: {
  ranges: Record<TrendRangeKey, TrendRange>;
  span?: 3 | 4 | 5 | 6 | 8 | 12;
}) {
  const [range, setRange] = useState<TrendRangeKey>("month");
  const [hover, setHover] = useState<number | null>(null);
  const data = ranges[range];

  const W = 640;
  const H = 216;
  const padL = 34;
  const padR = 10;
  const padT = 16;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxV = Math.max(4, ...data.booking, ...data.claim);
  const n = data.labels.length;
  const x = (i: number) => (n <= 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW);
  const y = (v: number) => padT + plotH - (v / maxV) * plotH;
  const bookingPts: [number, number][] = data.booking.map((v, i) => [x(i), y(v)]);
  const claimPts: [number, number][] = data.claim.map((v, i) => [x(i), y(v)]);
  const ticks = [0, 1, 2, 3, 4].map((i) => (maxV / 4) * i);

  const delta =
    data.prevTotal > 0
      ? ((data.total - data.prevTotal) / data.prevTotal) * 100
      : data.total > 0
        ? null
        : 0;
  const deltaClass = delta === null ? "new" : delta > 0 ? "up" : delta < 0 ? "down" : "flat";

  const onMove = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(x(i) - px);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    setHover(best);
  };

  const hoverPct = hover !== null ? (x(hover) / W) * 100 : 0;
  const tipShift = hoverPct < 12 ? "0%" : hoverPct > 88 ? "-100%" : "-50%";

  return (
    <section className={`dash-card velora-trend span-${span}`}>
      <div className="dash-card-head">
        <div>
          <h3>Aktivitas Operasional</h3>
          <p>Booking dan klaim dibuat</p>
        </div>
        <div className="trend-toggle" role="group" aria-label="Rentang aktivitas">
          {RANGE_LABELS.map((r) => (
            <button
              key={r.key}
              type="button"
              className={range === r.key ? "active" : ""}
              aria-pressed={range === r.key}
              onClick={() => {
                setRange(r.key);
                setHover(null);
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="trend-head">
        <div className="trend-total">
          <strong>{data.total.toLocaleString("id-ID")}</strong>
          <span>{data.totalLabel}</span>
        </div>
        <span className={`kpi-delta ${deltaClass}`} title={`vs ${data.prevLabel}`}>
          {delta === null ? (
            <>Baru</>
          ) : delta > 0 ? (
            <>
              <ArrowUpRight size={12} />+{delta.toLocaleString("id-ID", { maximumFractionDigits: 1 })}% vs {data.prevLabel}
            </>
          ) : delta < 0 ? (
            <>
              <ArrowDownLeft size={12} />
              {delta.toLocaleString("id-ID", { maximumFractionDigits: 1 })}% vs {data.prevLabel}
            </>
          ) : (
            <>0% vs {data.prevLabel}</>
          )}
        </span>
      </div>

      <div className="chart-legend">
        <span>
          <i style={{ background: "#0e9594" }} /> Booking dibuat
        </span>
        <span>
          <i style={{ background: "#d97706" }} /> Klaim dibuat
        </span>
      </div>

      <div className="trend-chart-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="chart-svg trend-svg"
          role="img"
          aria-label={`Aktivitas ${data.totalLabel}: ${data.total} dibuat`}
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
        >
          {ticks.map((t, i) => {
            const yy = y(t);
            return (
              <g key={i}>
                <line x1={padL} x2={W - padR} y1={yy} y2={yy} stroke="var(--border)" strokeWidth={i === 0 ? 1.2 : 0.7} />
                <text x={padL - 6} y={yy + 3} textAnchor="end" fontSize={8.5} fill="var(--muted)">
                  {Math.round(t)}
                </text>
              </g>
            );
          })}
          {hover !== null && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={padT}
              y2={padT + plotH}
              stroke="var(--muted)"
              strokeWidth={1}
              strokeDasharray="3 3"
              opacity={0.5}
            />
          )}
          <path
            d={smoothPath(bookingPts)}
            fill="none"
            stroke="#0e9594"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="trend-line"
          />
          <path
            d={smoothPath(claimPts)}
            fill="none"
            stroke="#d97706"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="trend-line"
          />
          {bookingPts.map(([px, py], i) => (
            <circle
              key={`b${i}`}
              cx={px}
              cy={py}
              r={hover === i ? 5 : 3.2}
              fill="#0e9594"
              stroke="var(--surface)"
              strokeWidth={1.6}
            >
              <title>{`${data.labels[i]} — Booking: ${data.booking[i]}`}</title>
            </circle>
          ))}
          {claimPts.map(([px, py], i) => (
            <circle
              key={`c${i}`}
              cx={px}
              cy={py}
              r={hover === i ? 5 : 3.2}
              fill="#d97706"
              stroke="var(--surface)"
              strokeWidth={1.6}
            >
              <title>{`${data.labels[i]} — Klaim: ${data.claim[i]}`}</title>
            </circle>
          ))}
          {data.labels.map((lab, i) => (
            <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize={9} fill="var(--muted)">
              {lab}
            </text>
          ))}
        </svg>
        {hover !== null && (
          <div
            className="trend-tip"
            style={{ left: `${hoverPct}%`, transform: `translateX(${tipShift})` }}
            role="status"
          >
            <b>{data.labels[hover]}</b>
            <span>
              {data.booking[hover]} booking · {data.claim[hover]} klaim
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
