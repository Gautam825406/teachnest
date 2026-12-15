"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Clock, RotateCcw, XCircle, type LucideIcon } from "lucide-react";
import { formatINR, type RevenuePoint } from "@/lib/api";

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

/** Compact rupee label for axis ticks: Rs.0, Rs.500, Rs.1.5k, Rs.2.4L. */
function compactINR(n: number): string {
  if (n >= 100000) return `Rs.${+(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `Rs.${+(n / 1000).toFixed(1)}k`;
  return `Rs.${Math.round(n)}`;
}

/** Round a raw step up to a "nice" one (1, 2, 2.5, 5 × 10^k). */
function niceStep(v: number): number {
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

/** Evenly spaced round ticks from 0 that clear the max with a little headroom. */
function niceTicks(max: number, target = 4): number[] {
  if (max <= 0) return [0, 250, 500, 750, 1000];
  const step = niceStep((max * 1.08) / target);
  const top = Math.ceil((max * 1.08) / step) * step;
  const ticks: number[] = [];
  for (let t = 0; t <= top + step / 2; t += step) ticks.push(t);
  return ticks;
}

function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function longDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

/** Track an element's rendered width so the SVG draws at true pixel size. */
function useWidth<T extends HTMLElement>(fallback = 640) {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth || fallback);
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fallback]);
  return { ref, width };
}

/** Column path: square at the baseline, 4px rounded data-end. */
function columnPath(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

/* ------------------------------------------------------------------ */
/* Revenue column chart                                                */
/* ------------------------------------------------------------------ */

const H = 248;
const PAD = { top: 18, right: 12, bottom: 30, left: 58 };

export function RevenueChart({ data, view }: { data: RevenuePoint[]; view: "chart" | "table" }) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const total = data.reduce((s, p) => s + p.amount, 0);
  const avg = data.length ? total / data.length : 0;
  const ticks = niceTicks(Math.max(...data.map((p) => p.amount), 0));
  const yMax = ticks[ticks.length - 1];

  const plotW = Math.max(width - PAD.left - PAD.right, 10);
  const plotH = H - PAD.top - PAD.bottom;
  const band = data.length ? plotW / data.length : plotW;
  const barW = Math.max(2, Math.min(24, band * 0.62));
  const y = (v: number) => PAD.top + plotH - (v / yMax) * plotH;
  // Thin out x labels so they never collide (~64px per label).
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(plotW / 64))));

  const hovered = hover !== null ? data[hover] : null;
  const tipLeft = hover !== null ? PAD.left + band * hover + band / 2 : 0;

  if (view === "table") {
    return (
      <div className="max-h-[260px] overflow-y-auto rounded-lg border border-stone-200 dark:border-stone-800">
        <table className="w-full text-left text-[13px]">
          <thead className="sticky top-0 bg-stone-50 text-[11px] uppercase tracking-wider text-stone-500 dark:bg-stone-900 dark:text-stone-400">
            <tr>
              <th className="px-3 py-2 font-medium">Date</th>
              <th className="px-3 py-2 text-right font-medium">Revenue</th>
              <th className="px-3 py-2 text-right font-medium">Paid orders</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
            {[...data].reverse().map((p) => (
              <tr key={p.date}>
                <td className="px-3 py-2 text-stone-700 dark:text-stone-300">{longDate(p.date)}</td>
                <td className="tnum px-3 py-2 text-right font-medium text-stone-900 dark:text-stone-100">{formatINR(p.amount)}</td>
                <td className="tnum px-3 py-2 text-right text-stone-600 dark:text-stone-400">{p.orders}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div ref={ref} className="relative w-full" onMouseLeave={() => setHover(null)}>
      <svg width={width} height={H} role="img" aria-label={`Daily revenue, ${data.length} days, total ${formatINR(total)}`} className="block overflow-visible">
        {/* Gridlines + y ticks */}
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={PAD.left + plotW}
              y1={y(t)}
              y2={y(t)}
              className={t === 0 ? "stroke-stone-300 dark:stroke-stone-700" : "stroke-stone-200/80 dark:stroke-stone-800"}
              strokeWidth={1}
            />
            <text x={PAD.left - 10} y={y(t)} dy="0.32em" textAnchor="end" className="tnum fill-stone-500 text-[11px] dark:fill-stone-400">
              {compactINR(t)}
            </text>
          </g>
        ))}

        {/* Hover band */}
        {hover !== null && (
          <rect x={PAD.left + band * hover} y={PAD.top} width={band} height={plotH} className="fill-stone-100 dark:fill-stone-800/60" rx={6} />
        )}

        {/* Columns */}
        {data.map((p, i) => {
          const h = (p.amount / yMax) * plotH;
          if (h <= 0) return null;
          const x = PAD.left + band * i + (band - barW) / 2;
          return (
            <path
              key={p.date}
              d={columnPath(x, y(p.amount), barW, h)}
              className="viz-bar fill-[#257de0] transition-opacity duration-200 dark:fill-[#338ced]"
              style={{ opacity: hover === null || hover === i ? 1 : 0.45, animationDelay: `${Math.min(i * 25, 400)}ms` }}
            />
          );
        })}

        {/* Average reference line */}
        {avg > 0 && (
          <g>
            <line x1={PAD.left} x2={PAD.left + plotW} y1={y(avg)} y2={y(avg)} strokeDasharray="6 4" strokeWidth={1.5} className="stroke-stone-500 dark:stroke-stone-400" />
            {/* Label sits at the left end with a surface-coloured halo so it stays legible over any column. */}
            <text
              x={PAD.left + 6}
              y={y(avg) - 6}
              textAnchor="start"
              paintOrder="stroke"
              strokeWidth={4}
              strokeLinejoin="round"
              className="tnum fill-stone-600 stroke-white text-[11px] font-medium dark:fill-stone-300 dark:stroke-stone-900"
            >
              Avg {compactINR(avg)}/day
            </text>
          </g>
        )}

        {/* X labels */}
        {/* Label every Nth day, counted back from today so the latest day is always labelled. */}
        {data.map((p, i) =>
          (data.length - 1 - i) % labelEvery === 0 ? (
            <text key={p.date} x={PAD.left + band * i + band / 2} y={H - 8} textAnchor="middle" className="fill-stone-500 text-[11px] dark:fill-stone-400">
              {shortDate(p.date)}
            </text>
          ) : null,
        )}

        {/* Hit targets: full band height, focusable for keyboard users */}
        {data.map((p, i) => (
          <rect
            key={p.date}
            x={PAD.left + band * i}
            y={PAD.top}
            width={band}
            height={plotH}
            fill="transparent"
            tabIndex={0}
            aria-label={`${longDate(p.date)}: ${formatINR(p.amount)} from ${p.orders} paid order${p.orders === 1 ? "" : "s"}`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            className="cursor-default outline-none"
          />
        ))}
      </svg>

      {hovered && (
        <div
          className="pointer-events-none absolute z-10 min-w-[150px] -translate-x-1/2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-[12px] shadow-lg dark:border-stone-700 dark:bg-stone-900"
          style={{ left: Math.min(Math.max(tipLeft, 80), width - 80), top: 0 }}
          role="status"
        >
          <p className="font-medium text-stone-500 dark:text-stone-400">{longDate(hovered.date)}</p>
          <p className="mt-1 flex items-center gap-2 text-stone-900 dark:text-stone-100">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-[#257de0] dark:bg-[#338ced]" />
            <span className="tnum text-[14px] font-semibold">{formatINR(hovered.amount)}</span>
          </p>
          <p className="tnum mt-0.5 text-stone-500 dark:text-stone-400">
            {hovered.orders} paid order{hovered.orders === 1 ? "" : "s"}
          </p>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Order status — tall segmented bar + icon/label legend               */
/* ------------------------------------------------------------------ */

const STATUS_META: Record<string, { label: string; icon: LucideIcon; fill: string; ink: string; order: number }> = {
  SUCCESS: { label: "Paid", icon: CheckCircle2, fill: "bg-[#0aac23]", ink: "text-white", order: 0 },
  PENDING: { label: "Pending", icon: Clock, fill: "bg-[#fbb315]", ink: "text-[#0b0b0b]", order: 1 },
  FAILED: { label: "Failed", icon: XCircle, fill: "bg-[#dc3c3d]", ink: "text-white", order: 2 },
  REFUNDED: { label: "Refunded", icon: RotateCcw, fill: "bg-stone-400 dark:bg-stone-500", ink: "text-white", order: 3 },
};

function metaFor(status: string) {
  return (
    STATUS_META[status] ?? {
      label: status.charAt(0) + status.slice(1).toLowerCase(),
      icon: Clock,
      fill: "bg-stone-300 dark:bg-stone-600",
      ink: "text-stone-900 dark:text-white",
      order: 9,
    }
  );
}

const ICON_TINT: Record<string, string> = {
  SUCCESS: "text-[#0aac23]",
  PENDING: "text-[#d99600] dark:text-[#fbb315]",
  FAILED: "text-[#dc3c3d]",
};

export function OrderStatusBreakdown({ counts }: { counts: Record<string, number> }) {
  const rows = useMemo(
    () =>
      Object.entries(counts)
        .filter(([, n]) => n > 0)
        .sort((a, b) => metaFor(a[0]).order - metaFor(b[0]).order),
    [counts],
  );
  const total = rows.reduce((s, [, n]) => s + n, 0);

  if (total === 0) {
    return <p className="py-8 text-center text-[13px] text-stone-500 dark:text-stone-400">No orders yet. They will appear here as students purchase courses.</p>;
  }

  return (
    <div>
      <div className="flex h-7 w-full gap-[2px]" role="img" aria-label={rows.map(([s, n]) => `${metaFor(s).label} ${n} of ${total}`).join(", ")}>
        {rows.map(([status, n]) => {
          const m = metaFor(status);
          const pct = (n / total) * 100;
          return (
            <div
              key={status}
              className={`flex items-center justify-center rounded-[4px] text-[11px] font-semibold ${m.fill} ${m.ink}`}
              style={{ width: `${pct}%` }}
              title={`${m.label}: ${n} (${Math.round(pct)}%)`}
            >
              {pct >= 14 ? `${Math.round(pct)}%` : ""}
            </div>
          );
        })}
      </div>
      <ul className="mt-4 space-y-2.5">
        {rows.map(([status, n]) => {
          const m = metaFor(status);
          const Icon = m.icon;
          return (
            <li key={status} className="flex items-center gap-2.5 text-[13px]">
              <Icon size={16} className={`shrink-0 ${ICON_TINT[status] ?? "text-stone-500 dark:text-stone-400"}`} aria-hidden />
              <span className="text-stone-700 dark:text-stone-300">{m.label}</span>
              <span className="tnum ml-auto font-semibold text-stone-900 dark:text-stone-100">{n}</span>
              <span className="tnum w-10 text-right text-stone-500 dark:text-stone-400">{Math.round((n / total) * 100)}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
