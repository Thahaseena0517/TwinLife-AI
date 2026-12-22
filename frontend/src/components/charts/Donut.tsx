import { motion } from "framer-motion";
import type { ReactNode } from "react";

export type Slice = { label: string; value: number; color: string };

/** Animated donut; slices sweep in clockwise from 12 o'clock. */
export function Donut({ slices, size = 200, thickness = 22, center }: { slices: Slice[]; size?: number; thickness?: number; center?: ReactNode }) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={slices.map((s) => `${s.label} ${Math.round((s.value / (total || 1)) * 100)}%`).join(", ")}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(212 175 55 / 0.08)" strokeWidth={thickness} />
        {total > 0 &&
          slices.filter((s) => s.value > 0).map((s, i) => {
            const len = (s.value / total) * c;
            const dash = `${Math.max(0, len - 2)} ${c}`;
            const start = offset;
            offset += len;
            return (
              <motion.circle
                key={s.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={thickness}
                strokeDasharray={dash}
                initial={{ strokeDashoffset: -start + len, opacity: 0 }}
                animate={{ strokeDashoffset: -start, opacity: 1 }}
                transition={{ duration: 0.9, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
              />
            );
          })}
      </svg>
      {center && <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{center}</div>}
    </div>
  );
}
