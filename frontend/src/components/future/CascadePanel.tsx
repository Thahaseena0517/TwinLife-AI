import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowDownRight,
  ArrowUpRight,
  Baby,
  Briefcase,
  Car,
  Droplet,
  Flame,
  GitBranch,
  HeartPulse,
  Hospital,
  Loader2,
  ShieldCheck,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { Panel } from "../dashboard/Panel";
import { getCascadePresets, runCascade } from "../../lib/api";
import { formatINR } from "../../lib/format";
import type { CascadeMetric } from "../../lib/types";

const PRESET_ICONS: Record<string, LucideIcon> = {
  droplet: Droplet,
  heart: HeartPulse,
  flame: Flame,
  briefcase: Briefcase,
  car: Car,
  "trending-up": TrendingUp,
  hospital: Hospital,
  baby: Baby,
};

const DOMAIN_STYLE: Record<string, { border: string; badge: string; icon: LucideIcon; iconColor: string }> = {
  event: { border: "border-gold/45 bg-gold/10", badge: "text-gold", icon: GitBranch, iconColor: "text-gold" },
  health: { border: "border-health/35 bg-health/5", badge: "text-health", icon: HeartPulse, iconColor: "text-health" },
  insurance: { border: "border-insurance/35 bg-insurance/5", badge: "text-insurance", icon: ShieldCheck, iconColor: "text-insurance" },
  finance: { border: "border-finance/35 bg-finance/5", badge: "text-finance", icon: Wallet, iconColor: "text-finance" },
};

function fmtVal(value: number | null, unit: string) {
  if (value === null || !Number.isFinite(value)) return "—";
  if (unit === "₹") return formatINR(value);
  if (unit === "%") return `${value.toFixed(1)}%`;
  if (unit === "months") return `${value.toFixed(1)} mo`;
  return String(value);
}

function MetricRow({ m }: { m: CascadeMetric }) {
  const changed = m.before !== null && m.after !== null && Math.abs(m.after - m.before) > 1e-9;
  const good = changed && m.after !== null && m.before !== null && (m.after > m.before) === (m.better === "higher");
  const up = changed && m.after !== null && m.before !== null && m.after > m.before;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gold/10 py-1.5 text-xs first:border-t-0">
      <span className="text-ivory/85">{m.label}</span>
      <span className="flex items-center gap-1.5 font-mono">
        <span className="text-taupe">{fmtVal(m.before, m.unit)}</span>
        <span className="text-taupe/60">→</span>
        <span className={`inline-flex items-center gap-0.5 font-semibold ${!changed ? "text-ivory" : good ? "text-good" : "text-risk"}`}>
          {changed && (up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />)}
          {fmtVal(m.after, m.unit)}
        </span>
      </span>
    </div>
  );
}

export function CascadePanel({ userId }: { userId: string }) {
  const presets = useQuery({
    queryKey: ["cascade-presets"],
    queryFn: getCascadePresets,
    staleTime: Infinity,
  });
  const list = presets.data?.presets ?? [];
  const [selected, setSelected] = useState<string>("diabetes");
  const activeKey = list.some((p) => p.key === selected) ? selected : list[0]?.key;

  const result = useQuery({
    queryKey: ["cascade", userId, activeKey],
    queryFn: () => runCascade(userId, activeKey!),
    enabled: Boolean(userId && activeKey),
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  const data = result.data;

  return (
    <Panel
      title="Cross-domain ripple effects"
      icon={GitBranch}
      subtitle="Pick one life event to trace how it flows across health, insurance, cash flow and 10-year wealth (nothing is saved)"
      maxBody={false}
      action={result.isFetching ? <Loader2 className="h-4 w-4 animate-spin text-gold" /> : undefined}
    >
      <div className="flex flex-col gap-6">
        {presets.isPending ? (
          <div className="h-16 animate-pulse rounded-xl bg-gold/5" />
        ) : presets.isError ? (
          <p className="text-sm text-risk">Could not load ripple presets: {presets.error.message}</p>
        ) : (
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Life event presets">
            {list.map((p) => {
              const Icon = PRESET_ICONS[p.icon] ?? GitBranch;
              const active = p.key === activeKey;
              return (
                <motion.button
                  key={p.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setSelected(p.key)}
                  className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                    active
                      ? "border-gold/70 bg-gold/15 text-champagne"
                      : "border-gold/15 bg-ink/40 text-taupe hover:border-gold/45 hover:text-ivory"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 text-gold" />
                  {p.label}
                </motion.button>
              );
            })}
          </div>
        )}

        {result.isError && <p className="text-sm text-risk">{result.error.message}</p>}

        {!data && result.isPending && (
          <div className="flex h-48 items-center justify-center gap-2 text-sm text-taupe">
            <Loader2 className="h-5 w-5 animate-spin text-gold" /> Tracing ripple effects across your twins…
          </div>
        )}

        <AnimatePresence mode="wait">
          {data && (
            <motion.div
              key={data.preset}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.3 }}
              className="flex flex-col gap-5"
            >
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  { label: "One-time cost", value: formatINR(data.money.one_time), tone: "text-ivory" },
                  { label: "Out of pocket", value: formatINR(data.money.out_of_pocket), tone: data.money.out_of_pocket > 0 ? "text-risk" : "text-good" },
                  { label: "Covered / income lost", value: `${formatINR(data.money.covered)} / ${formatINR(data.money.income_lost)}`, tone: "text-champagne" },
                  {
                    label: "10-year wealth impact",
                    value: `${data.corpus_delta >= 0 ? "+" : ""}${formatINR(data.corpus_delta)}`,
                    tone: data.corpus_delta >= 0 ? "text-good" : "text-risk",
                  },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl border border-gold/15 bg-ink/40 p-3">
                    <p className="text-[10px] tracking-widest text-taupe uppercase">{stat.label}</p>
                    <p className={`mt-1 font-mono text-sm font-semibold ${stat.tone}`}>{stat.value}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-col items-stretch">
                {data.nodes.map((node, idx) => {
                  const style = DOMAIN_STYLE[node.domain] ?? DOMAIN_STYLE.event;
                  const Icon = style.icon;
                  const edge = data.edges.find((e) => e.from === node.id);
                  return (
                    <div key={node.id} className="flex flex-col items-stretch">
                      <motion.div
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.06 }}
                        className={`rounded-2xl border p-4 ${style.border}`}
                      >
                        <div className="mb-2 flex items-center gap-2">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink/70">
                            <Icon className={`h-4 w-4 ${style.iconColor}`} />
                          </span>
                          <h3 className="font-display text-sm font-semibold text-ivory">{node.title}</h3>
                          <span className={`ml-auto text-[10px] tracking-widest uppercase ${style.badge}`}>{node.domain}</span>
                        </div>
                        {node.notes && node.notes.length > 0 && (
                          <ul className="space-y-1 text-xs text-taupe">
                            {node.notes.map((n) => (
                              <li key={n}>• {n}</li>
                            ))}
                          </ul>
                        )}
                        {node.metrics.length > 0 && (
                          <div className="mt-2">
                            {node.metrics.map((m) => (
                              <MetricRow key={m.label} m={m} />
                            ))}
                          </div>
                        )}
                      </motion.div>
                      {edge && (
                        <div className="flex items-center gap-2 py-1.5 pl-6 text-[11px] text-taupe">
                          <ArrowDown className="h-3.5 w-3.5 text-gold/80" />
                          <span>{edge.label}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <p className="text-[11px] text-taupe/75">{data.disclaimer}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Panel>
  );
}
