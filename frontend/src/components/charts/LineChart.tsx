import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

export type Series = { label: string; color: string; values: (number | null)[]; dashed?: boolean; width?: number };
export type Band = { lo: number[]; hi: number[]; color: string };

type Props = {
  x: number[];
  series: Series[];
  band?: Band;
  height?: number;
  formatY?: (v: number) => string;
  formatX?: (v: number) => string;
  yMin?: number;
  yMax?: number;
  ariaLabel: string;
};

const PAD = { top: 14, right: 16, bottom: 26, left: 62 };

/** Multi-series SVG line chart with an optional percentile band and a hover read-out. */
export function LineChart({ x, series, band, height = 240, formatY = String, formatX = String, yMin, yMax, ariaLabel }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // Draw in real pixels so axis labels stay legible in narrow columns.
    const observer = new ResizeObserver(([entry]) => setW(Math.max(220, Math.round(entry.contentRect.width))));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const values = [...series.flatMap((s) => s.values.filter((v): v is number => v !== null)), ...(band ? [...band.lo, ...band.hi] : [])];
  const lo = yMin ?? Math.min(0, ...values);
  const hi = yMax ?? Math.max(1, ...values) * 1.05;
  const H = height;
  const px = (i: number) => PAD.left + (x.length <= 1 ? 0 : ((x[i] - x[0]) / (x[x.length - 1] - x[0])) * (W - PAD.left - PAD.right));
  const py = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo || 1)) * (H - PAD.top - PAD.bottom);
  const path = (vals: (number | null)[]) =>
    vals.reduce((d, v, i) => (v === null ? d : `${d}${d && vals[i - 1] !== null ? " L" : " M"} ${px(i)},${py(v)}`), "").trim();
  const bandPath = band
    ? `M ${band.hi.map((v, i) => `${px(i)},${py(v)}`).join(" L ")} L ${band.lo.map((v, i) => `${px(i)},${py(v)}`).reverse().join(" L ")} Z`
    : "";
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => lo + t * (hi - lo));
  const labelIdx = x.reduce<number[]>((shown, _, i) => {
    const last = shown[shown.length - 1];
    if (i === x.length - 1 && last !== undefined && px(i) - px(last) < 40) shown.pop();
    if (last === undefined || px(i) - px(shown[shown.length - 1] ?? -Infinity) >= 40 || i === x.length - 1) shown.push(i);
    return shown;
  }, []);

  return (
    <div className="relative" ref={box}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        className="block max-w-full overflow-visible"
        role="img"
        aria-label={ariaLabel}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rel = ((e.clientX - rect.left) / rect.width) * W;
          let best = 0;
          x.forEach((_, i) => { if (Math.abs(px(i) - rel) < Math.abs(px(best) - rel)) best = i; });
          setHover(best);
        }}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={W - PAD.right} y1={py(v)} y2={py(v)} stroke="rgb(212 175 55 / 0.08)" />
            <text x={PAD.left - 8} y={py(v) + 4} textAnchor="end" className="fill-taupe text-[10px]">{formatY(v)}</text>
          </g>
        ))}
        {labelIdx.map((i) => (
          <text key={i} x={px(i)} y={H - 6} textAnchor="middle" className="fill-taupe text-[10px]">{formatX(x[i])}</text>
        ))}
        {band && <motion.path d={bandPath} fill={band.color} initial={false} animate={{ d: bandPath }} transition={{ duration: 0.6 }} />}
        {series.map((s) => (
          <motion.path
            key={s.label}
            d={path(s.values)}
            fill="none"
            stroke={s.color}
            strokeWidth={s.width ?? 2.5}
            strokeDasharray={s.dashed ? "5 5" : undefined}
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1, d: path(s.values) }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
          />
        ))}
        {hover !== null && (
          <g>
            <line x1={px(hover)} x2={px(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="rgb(245 230 184 / 0.35)" />
            {series.map((s) => s.values[hover] !== null && (
              <circle key={s.label} cx={px(hover)} cy={py(s.values[hover]!)} r={4} fill={s.color} />
            ))}
          </g>
        )}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-taupe">
        {series.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className="h-0.5 w-4" style={{ background: s.color, opacity: s.dashed ? 0.6 : 1 }} /> {s.label}
            {hover !== null && s.values[hover] !== null && <span className="font-mono text-champagne">{formatY(s.values[hover]!)}</span>}
          </span>
        ))}
        {hover !== null && <span className="ml-auto font-mono">{formatX(x[hover])}</span>}
      </div>
    </div>
  );
}
