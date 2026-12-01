import React, { useId, useMemo, useState } from "react";
import { motion } from "framer-motion";
import type { ChartPoint } from "../lib/types";
import { cn, fmtCompact, fmtNum, fmtVND } from "../lib/utils";

export type ChartFormat = "money" | "num" | "pct";
const formatValue = (v: number, format: ChartFormat = "num") =>
  format === "money" ? fmtVND(v, true) : format === "pct" ? `${Math.round(v)}%` : fmtNum(v);

export interface SeriesSpec {
  label: string;
  tone?: string;
  points: ChartPoint[];
}

const TONES = ["brand", "violet", "info", "ok", "warn", "danger"];
const toneVar = (t?: string) => `var(--${t ?? "brand"})`;

/* ------------------------------------------------------------------ */
/*  Area / line chart                                                  */
/* ------------------------------------------------------------------ */
export function AreaChart({
  series, format = "num", height = 230, showGrid = true, compare = false,
}: { series: SeriesSpec[]; format?: ChartFormat; height?: number; showGrid?: boolean; compare?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const W = 680;
  const H = 240;
  const PAD = { l: 46, r: 14, t: 16, b: 26 };
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const len = Math.max(series[0]?.points.length ?? 2, 2);

  const all = series.flatMap((s) => s.points.map((p) => p.value));
  const max = Math.max(...all, 1) * 1.12;
  const x = (i: number) => PAD.l + (i / (len - 1)) * iw;
  const y = (v: number) => PAD.t + ih - (v / max) * ih;

  const pathFor = (pts: ChartPoint[]) => {
    if (!pts.length) return "";
    const coords = pts.map((p, i) => [x(i), y(p.value)] as const);
    let d = `M ${coords[0][0]},${coords[0][1]}`;
    for (let i = 1; i < coords.length; i++) {
      const [x0, y0] = coords[i - 1];
      const [x1, y1] = coords[i];
      const cx = (x0 + x1) / 2;
      d += ` C ${cx},${y0} ${cx},${y1} ${x1},${y1}`;
    }
    return d;
  };

  const ticks = 4;
  return (
    <div className="relative w-full" style={{ height }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label="Biểu đồ xu hướng">
        <defs>
          {series.map((s, si) => (
            <linearGradient key={si} id={`${uid}-g${si}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={toneVar(s.tone)} stopOpacity="0.26" />
              <stop offset="100%" stopColor={toneVar(s.tone)} stopOpacity="0.01" />
            </linearGradient>
          ))}
        </defs>
        {showGrid && Array.from({ length: ticks + 1 }, (_, i) => {
          const v = (max / ticks) * i;
          const yy = y(v);
          return (
            <g key={i}>
              <line x1={PAD.l} x2={W - PAD.r} y1={yy} y2={yy} stroke="var(--line)" strokeDasharray={i === 0 ? "0" : "3 5"} strokeWidth="1" />
              <text x={PAD.l - 8} y={yy + 3.5} textAnchor="end" fontSize="9.5" fill="var(--muted)" fontFamily="var(--font-sans)">
                {formatValue(v, format)}
              </text>
            </g>
          );
        })}
        {series.map((s, si) => (
          <g key={si}>
            <motion.path
              d={`${pathFor(s.points)} L ${x(s.points.length - 1)},${PAD.t + ih} L ${PAD.l},${PAD.t + ih} Z`}
              fill={`url(#${uid}-g${si})`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.7, delay: 0.15 + si * 0.1 }}
            />
            <motion.path
              d={pathFor(s.points)}
              fill="none"
              stroke={toneVar(s.tone)}
              strokeWidth="2.4"
              strokeLinecap="round"
              initial={{ pathLength: 0 } as any}
              animate={{ pathLength: 1 } as any}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: si * 0.12 }}
            />
            {s.points.map((p, i) => (
              <circle
                key={i}
                cx={x(i)}
                cy={y(p.value)}
                r={hover === i ? 4 : 0}
                fill="var(--surface)"
                stroke={toneVar(s.tone)}
                strokeWidth="2.2"
              />
            ))}
          </g>
        ))}
        {series[0]?.points.map((p, i) => {
          const step = Math.ceil(len / 7);
          if (i % step !== 0 && i !== len - 1) return null;
          return (
            <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="9.5" fill="var(--muted)" fontFamily="var(--font-sans)">
              {p.label}
            </text>
          );
        })}
        {series[0]?.points.map((_, i) => (
          <rect
            key={`h-${i}`}
            x={x(i) - iw / (len - 1) / 2}
            y={PAD.t}
            width={iw / (len - 1)}
            height={ih}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          />
        ))}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[0.68rem] shadow-lg"
          style={{ left: `${((x(hover) / W) * 100)}%`, transform: "translateX(-50%)" }}
        >
          <div className="mb-0.5 font-semibold text-ink">{series[0]?.points[hover]?.label}</div>
          {series.map((s) => (
            <div key={s.label} className="flex items-center justify-between gap-3 text-muted">
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: toneVar(s.tone) }} />
                {s.label}
              </span>
              <span className="font-semibold tabular text-ink">{formatValue(s.points[hover]?.value ?? 0, format)}</span>
            </div>
          ))}
        </div>
      )}
      {compare && series.length > 1 && (
        <div className="absolute right-2 top-1 flex gap-3">
          {series.map((s) => (
            <span key={s.label} className="flex items-center gap-1 text-[0.68rem] text-muted">
              <span className="h-1.5 w-4 rounded-full" style={{ background: toneVar(s.tone) }} />
              {s.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Bar chart (vertical)                                               */
/* ------------------------------------------------------------------ */
export function BarChart({
  series, format = "num", height = 230, horizontal = false,
}: { series: SeriesSpec[]; format?: ChartFormat; height?: number; horizontal?: boolean }) {
  const pts = series[0]?.points ?? [];
  const max = Math.max(...pts.map((p) => p.value), 1);
  const W = 680;
  const H = 250;
  const PAD = { l: horizontal ? 110 : 42, r: 18, t: 18, b: horizontal ? 18 : 30 };
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const tone = series[0]?.tone ?? "brand";

  if (horizontal) {
    const rowH = ih / Math.max(pts.length, 1);
    return (
      <div className="w-full" style={{ height }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label="Biểu đồ cột ngang">
          {pts.map((p, i) => {
            const w = (p.value / max) * iw;
            const yy = PAD.t + i * rowH + rowH * 0.18;
            const bh = rowH * 0.64;
            return (
              <g key={p.label}>
                <text x={PAD.l - 10} y={yy + bh / 2 + 3.5} textAnchor="end" fontSize="10" fill="var(--ink-2)" fontFamily="var(--font-sans)">
                  {p.label}
                </text>
                <rect x={PAD.l} y={yy} width={iw} height={bh} rx={4} fill="var(--surface-3)" />
                <motion.rect
                  x={PAD.l} y={yy} height={bh} rx={4} fill={toneVar(tone)}
                  initial={{ width: 0 }} animate={{ width: w }} transition={{ duration: 0.7, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
                  opacity={0.92}
                />
                <text x={PAD.l + w + 6} y={yy + bh / 2 + 3.5} fontSize="9.5" fill="var(--muted)" fontFamily="var(--font-sans)">
                  {formatValue(p.value, format)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  const slot = iw / Math.max(pts.length, 1);
  const bw = Math.min(slot * 0.58, 46);
  return (
    <div className="w-full" style={{ height }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label="Biểu đồ cột">
        {[0, 0.5, 1].map((f) => (
          <line key={f} x1={PAD.l} x2={W - PAD.r} y1={PAD.t + ih * f} y2={PAD.t + ih * f} stroke="var(--line)" strokeDasharray={f === 1 ? "0" : "3 5"} />
        ))}
        {pts.map((p, i) => {
          const h = (p.value / max) * ih;
          const cx = PAD.l + slot * i + slot / 2;
          return (
            <g key={p.label}>
              <motion.rect
                x={cx - bw / 2} width={bw} rx={5} fill={toneVar(tone)} opacity={0.9}
                initial={{ height: 0, y: PAD.t + ih }}
                animate={{ height: h, y: PAD.t + ih - h }}
                transition={{ duration: 0.65, delay: i * 0.055, ease: [0.22, 1, 0.36, 1] }}
              />
              <text x={cx} y={PAD.t + ih - h - 6} textAnchor="middle" fontSize="9" fill="var(--muted)" fontFamily="var(--font-sans)">
                {formatValue(p.value, format)}
              </text>
              <text x={cx} y={H - 9} textAnchor="middle" fontSize="9.5" fill="var(--muted)" fontFamily="var(--font-sans)">
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Donut                                                              */
/* ------------------------------------------------------------------ */
export function DonutChart({
  series, centerLabel, centerValue, format = "num", height = 210,
}: { series: { label: string; value: number; tone?: string }[]; centerLabel?: string; centerValue?: string; format?: ChartFormat; height?: number }) {
  const total = series.reduce((s, p) => s + p.value, 0) || 1;
  const R = 54;
  const C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle cx="70" cy="70" r={R} fill="none" stroke="var(--surface-3)" strokeWidth="16" />
          {series.map((p, i) => {
            const frac = p.value / total;
            const dash = frac * C;
            const offset = acc * C;
            acc += frac;
            const tone = p.tone ?? TONES[i % TONES.length];
            return (
              <motion.circle
                key={p.label}
                cx="70" cy="70" r={R} fill="none"
                stroke={`var(--${tone})`}
                strokeWidth="16"
                strokeDasharray={`${Math.max(dash - 2, 0)} ${C - Math.max(dash - 2, 0)}`}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.5, delay: i * 0.08 }}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center">
          {centerLabel && <span className="text-[0.62rem] uppercase tracking-wide text-muted">{centerLabel}</span>}
          <span className="font-display text-lg font-semibold text-ink tabular">{centerValue ?? fmtNum(total)}</span>
        </div>
      </div>
      <ul className="w-full max-w-[230px] space-y-1.5">
        {series.map((p, i) => (
          <li key={p.label} className="flex items-center justify-between gap-2 text-[0.72rem]">
            <span className="flex min-w-0 items-center gap-1.5 text-ink-2">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: `var(--${p.tone ?? TONES[i % TONES.length]})` }} />
              <span className="truncate">{p.label}</span>
            </span>
            <span className="shrink-0 font-semibold tabular text-ink">
              {format === "pct" ? `${p.value}%` : fmtNum(p.value)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Mini stat bar                                                      */
/* ------------------------------------------------------------------ */
export function MiniBars({ data, tone = "brand", height = 34 }: { data: number[]; tone?: string; height?: number }) {
  const max = Math.max(...data, 1);
  return (
    <div className="flex items-end gap-[3px]" style={{ height }} aria-hidden>
      {data.map((d, i) => (
        <motion.span
          key={i}
          className="flex-1 rounded-sm"
          style={{ background: toneVar(tone), opacity: 0.35 + (d / max) * 0.6 }}
          initial={{ height: 0 }}
          animate={{ height: `${Math.max(8, (d / max) * 100)}%` }}
          transition={{ duration: 0.5, delay: i * 0.02 }}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Heat strip (SLA / activity)                                        */
/* ------------------------------------------------------------------ */
export function HeatStrip({ values, labels, tone = "brand" }: { values: number[]; labels?: string[]; tone?: string }) {
  const max = Math.max(...values, 1);
  return (
    <div>
      <div className="flex gap-1">
        {values.map((v, i) => (
          <div key={i} className="group relative flex-1">
            <div
              className="h-7 rounded-[5px] transition-transform group-hover:scale-y-110"
              style={{ background: toneVar(tone), opacity: 0.14 + (v / max) * 0.8 }}
            />
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded border border-line bg-surface px-1.5 py-0.5 text-[0.62rem] text-ink shadow group-hover:block">
              {labels?.[i]}: {fmtCompact(v)}
            </span>
          </div>
        ))}
      </div>
      {labels && (
        <div className="mt-1 flex justify-between text-[0.58rem] text-muted">
          <span>{labels[0]}</span>
          <span>{labels[labels.length - 1]}</span>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Gauge                                                              */
/* ------------------------------------------------------------------ */
export function Gauge({ value, max = 100, label, tone = "brand", size = 96 }: { value: number; max?: number; label?: string; tone?: string; size?: number }) {
  const r = 40;
  const c = Math.PI * r;
  const frac = Math.min(1, Math.max(0, value / max));
  return (
    <div className="flex flex-col items-center" style={{ width: size }}>
      <svg viewBox="0 0 100 56" className="w-full">
        <path d="M10 50 A40 40 0 0 1 90 50" fill="none" stroke="var(--surface-3)" strokeWidth="9" strokeLinecap="round" />
        <motion.path
          d="M10 50 A40 40 0 0 1 90 50" fill="none" stroke={toneVar(tone)} strokeWidth="9" strokeLinecap="round"
          strokeDasharray={`${c}`} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c - c * frac }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
        <text x="50" y="46" textAnchor="middle" fontSize="17" fontWeight="700" fill="var(--ink)" fontFamily="var(--font-display)">
          {Math.round(frac * 100)}%
        </text>
      </svg>
      {label && <span className="mt-1 text-center text-[0.65rem] leading-tight text-muted">{label}</span>}
    </div>
  );
}

export function ChartLegend({ items }: { items: { label: string; tone: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5 text-[0.68rem] text-muted">
          <span className="h-2 w-2 rounded-full" style={{ background: toneVar(i.tone) }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}
