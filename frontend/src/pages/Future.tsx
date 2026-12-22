import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ListChecks, Loader2, Pause, Play, ScanLine, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LineChart } from "../components/charts/LineChart";
import { Panel } from "../components/dashboard/Panel";
import { CascadePanel } from "../components/future/CascadePanel";
import { ScoreRing } from "../components/ui/ScoreRing";
import { getFuture } from "../lib/api";
import { useLatestSnapshot } from "../lib/queries";
import type { FuturePoint } from "../lib/types";
import { useCurrentUser } from "../lib/user";

const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

function Rings({ title, p, highlight }: { title: string; p: FuturePoint; highlight?: boolean }) {
  return (
    <div className={`flex flex-col items-center gap-4 rounded-2xl border p-5 ${highlight ? "border-gold/40 bg-gold/5" : "border-gold/10 bg-ink/40"}`}>
      <span className={`text-xs tracking-[0.25em] uppercase ${highlight ? "text-metal font-semibold" : "text-taupe"}`}>{title}</span>
      <div className="flex flex-wrap justify-center gap-4">
        <ScoreRing value={p.health_score} label="Health" color="#E0A899" size={110} />
        <ScoreRing value={p.stability_score} label="Money" color="#D4AF37" size={110} />
        <ScoreRing value={p.insurance_score} label="Cover" color="#C9CED6" size={110} />
      </div>
    </div>
  );
}

function FutureView({ userId }: { userId: string }) {
  const future = useQuery({ queryKey: ["future", userId], queryFn: () => getFuture(userId), staleTime: 60_000 });
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const count = future.data?.current.length ?? 0;
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setIdx((i) => {
      if (i >= count - 1) {
        setPlaying(false);
        return i;
      }
      return i + 1;
    }), 1400);
    return () => clearInterval(timer);
  }, [playing, count]);

  if (future.isPending) {
    return (
      <div className="glass flex h-80 flex-col items-center justify-center gap-3 text-sm text-taupe">
        <Loader2 className="h-6 w-6 animate-spin text-gold" /> Ageing your twin 20 years on two paths…
      </div>
    );
  }
  if (future.isError) return <div className="glass p-6 text-sm text-risk">{future.error.message}</div>;
  const f = future.data;
  const now = f.current[idx];

  return (
    <Panel title="Future you" icon={Sparkles} subtitle="Press play or drag to age your twin on both paths" maxBody={false}>
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-4">
          <button type="button" aria-label={playing ? "Pause" : "Play through the years"}
            onClick={() => { if (idx >= count - 1) setIdx(0); setPlaying((p) => !p); }}
            className="btn-gold h-11 w-11 shrink-0 justify-center rounded-full p-0">
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <div className="flex-1">
            <input type="range" min={0} max={count - 1} step={1} value={idx} aria-label="Years ahead"
              onChange={(e) => { setPlaying(false); setIdx(Number(e.target.value)); }}
              className="gold-range w-full" style={{ ["--pct" as string]: `${(idx / Math.max(1, count - 1)) * 100}%` }} />
            <div className="mt-1 flex justify-between text-[10px] text-taupe">
              {f.current.map((p, i) => (
                <button key={p.year} type="button" onClick={() => { setPlaying(false); setIdx(i); }} className={i === idx ? "text-champagne" : ""}>
                  {p.year ? `+${p.year}y` : "Now"}
                </button>
              ))}
            </div>
          </div>
          <div className="w-24 shrink-0 text-right">
            <p className="text-[10px] tracking-widest text-taupe uppercase">Age</p>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.p key={now.age} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
                className="font-display text-4xl font-bold text-metal">{now.age}</motion.p>
            </AnimatePresence>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Rings title="Carry on as now" p={now} />
          <Rings title="Follow the advice" p={f.improved[idx]} highlight />
        </div>
        <div className="rounded-2xl border border-gold/25 bg-gold/5 p-5">
          <p className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-widest text-champagne uppercase">
            <ListChecks className="h-4 w-4 text-gold" /> The advice behind "Follow the advice"
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {f.improvements.map((item) => (
              <li key={item} className="flex items-start gap-2 text-sm text-ivory/90">
                <span className="mt-0.5 text-gold">✓</span>
                {item}
              </li>
            ))}
          </ul>
          <details className="mt-3 text-xs text-taupe">
            <summary className="cursor-pointer text-champagne/80">Assumptions used</summary>
            <ul className="mt-2 flex flex-col gap-1">
              {f.assumptions.map((a) => <li key={a}>• {a}</li>)}
            </ul>
          </details>
        </div>
        <FutureCharts current={f.current} improved={f.improved} />
      </div>
    </Panel>
  );
}

function FutureCharts({ current, improved }: { current: FuturePoint[]; improved: FuturePoint[] }) {
  const [metric, setMetric] = useState<"scores" | "wealth" | "body">("scores");
  const years = current.map((p) => p.year);
  const pick = (k: keyof FuturePoint) => [current.map((p) => p[k] as number), improved.map((p) => p[k] as number)];
  const pathSeries = (k: keyof FuturePoint, color: string) => {
    const [cur, imp] = pick(k);
    return [{ label: "Current path", color: "#9A9283", values: cur, dashed: true }, { label: "With advice", color, values: imp }];
  };

  const charts = {
    scores: (
      <div className="grid gap-6 lg:grid-cols-3">
        {([["health_score", "Health", "#E0A899"], ["stability_score", "Financial", "#D4AF37"], ["insurance_score", "Insurance", "#C9CED6"]] as const).map(([k, label, color]) => (
          <div key={k}>
            <p className="mb-2 text-xs tracking-widest text-taupe uppercase">{label} score</p>
            <LineChart ariaLabel={`${label} score over 20 years`} height={200} x={years} yMin={0} yMax={100}
              series={pathSeries(k, color)} formatY={(v) => v.toFixed(0)} formatX={(v) => `+${v}y`} />
          </div>
        ))}
      </div>
    ),
    wealth: (
      <LineChart ariaLabel="Net worth over 20 years" x={years} series={pathSeries("net_worth", "#D4AF37")}
        formatY={(v) => `₹${compact.format(v)}`} formatX={(v) => `+${v}y`} />
    ),
    body: (
      <div className="grid gap-6 lg:grid-cols-3">
        {([["weight_kg", "Weight (kg)"], ["ap_hi", "Systolic BP"], ["cvd_risk", "CVD model %"]] as const).map(([k, label]) => {
          const [cur, imp] = pick(k);
          return (
            <div key={k}>
              <p className="mb-2 text-xs tracking-widest text-taupe uppercase">{label}</p>
              <LineChart ariaLabel={`${label} over 20 years`} height={200} x={years} yMin={Math.min(...cur, ...imp) * 0.9}
                series={pathSeries(k, "#E0A899")} formatY={(v) => v.toFixed(0)} formatX={(v) => `+${v}y`} />
            </div>
          );
        })}
      </div>
    ),
  };

  return (
    <div>
      <div role="tablist" className="mb-5 flex w-fit gap-1 rounded-xl border border-gold/15 bg-ink/60 p-1">
        {(["scores", "wealth", "body"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={metric === k} onClick={() => setMetric(k)}
            className={`rounded-lg px-3 py-1.5 text-xs capitalize ${metric === k ? "bg-gold/20 text-champagne" : "text-taupe hover:text-ivory"}`}>
            {k === "body" ? "Health markers" : k}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={metric} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
          {charts[metric]}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export function Future() {
  const userId = useCurrentUser();
  const latest = useLatestSnapshot(userId);
  if (!userId || latest.data === null) {
    return (
      <div className="glass mx-auto mt-10 max-w-xl p-10 text-center">
        <ScanLine className="mx-auto h-12 w-12 text-gold" />
        <h2 className="mt-5 font-display text-2xl font-semibold text-metal">Calibrate a twin first</h2>
        <Link to="/onboard" className="btn-gold mt-8">Calibrate twin</Link>
      </div>
    );
  }
  if (!latest.data) return <div className="glass h-96 animate-pulse" aria-busy />;
  return (
    <motion.div className="flex flex-col gap-5" initial="hidden" animate="show">
      <FutureView userId={userId} />
      <CascadePanel userId={userId} />
    </motion.div>
  );
}
