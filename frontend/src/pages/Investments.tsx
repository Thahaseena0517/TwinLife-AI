import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Calculator,
  Info,
  Landmark,
  ListChecks,
  LineChart as LineChartIcon,
  Loader2,
  PieChart,
  Plus,
  Receipt,
  Save,
  Scale,
  ScanLine,
  Sunset,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Donut } from "../components/charts/Donut";
import { LineChart } from "../components/charts/LineChart";
import { Panel } from "../components/dashboard/Panel";
import { NumberField, Segmented } from "../components/ui/Fields";
import { ScoreRing } from "../components/ui/ScoreRing";
import { ApiError, getInvestments, projectInvestments, saveInvestments } from "../lib/api";
import { formatINR, formatPct } from "../lib/format";
import { useLatestSnapshot } from "../lib/queries";
import type { AssetType, Bucket, Holding, InvestmentInputs, PortfolioAnalysis, RiskProfile } from "../lib/types";
import { useDebounced } from "../lib/useDebounced";
import { useCurrentUser } from "../lib/user";
import { ChatDrawer } from "../components/advisor/ChatDrawer";

export const BUCKET_COLORS: Record<Bucket, string> = {
  equity: "#D4AF37",
  debt: "#C9CED6",
  gold: "#F5E6B8",
  alternative: "#E0A899",
  cash: "#7FB77E",
};
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const lakh = (v: number) => `₹${compact.format(v)}`;

function Stat({ label, value, sub, icon: Icon }: { label: string; value: string; sub?: string; icon: typeof TrendingUp }) {
  return (
    <motion.div whileHover={{ y: -3 }} className="glass flex flex-col gap-1 p-5">
      <span className="flex items-center gap-2 text-[11px] tracking-widest text-taupe uppercase">
        <Icon className="h-3.5 w-3.5 text-gold" /> {label}
      </span>
      <span className="font-display text-2xl font-semibold text-ivory">{value}</span>
      {sub && <span className="text-xs text-taupe">{sub}</span>}
    </motion.div>
  );
}

function Meter({ label, used, limit, color = "#D4AF37" }: { label: string; used: number; limit: number; color?: string }) {
  const pct = Math.min(100, (used / (limit || 1)) * 100);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between text-xs">
        <span className="text-ivory/90">{label}</span>
        <span className="font-mono text-taupe">{formatINR(used)} / {formatINR(limit)}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-gold/10">
        <motion.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1 }} />
      </div>
    </div>
  );
}

function AllocationPanel({ a }: { a: PortfolioAnalysis }) {
  const slices = a.allocation.map((x) => ({ label: x.label, value: x.value, color: BUCKET_COLORS[x.bucket] }));
  return (
    <Panel title="Allocation vs target" icon={PieChart} subtitle={`Target for a ${a.risk_profile} investor${a.risk_profile_derived ? " (derived from age & stability)" : ""}`}>
      <div className="flex flex-col items-center gap-6 2xl:flex-row 2xl:items-start">
        <Donut
          slices={slices}
          size={180}
          center={<><span className="font-display text-xl font-semibold text-ivory">{lakh(a.total_value)}</span><span className="text-[10px] tracking-widest text-taupe uppercase">invested</span></>}
        />
        <div className="flex w-full flex-1 flex-col gap-3">
          {a.allocation.filter((x) => x.percent || x.target_percent).map((x) => (
            <div key={x.bucket} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-ivory/90">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: BUCKET_COLORS[x.bucket] }} /> {x.label}
                </span>
                <span className="font-mono text-taupe">
                  {x.percent}% <span className="opacity-60">/ {x.target_percent}%</span>{" "}
                  <span className={Math.abs(x.drift) < 5 ? "text-good" : "text-warn"}>{x.drift > 0 ? "+" : ""}{x.drift}</span>
                </span>
              </div>
              <div className="relative h-2 rounded-full bg-gold/10">
                <motion.div className="absolute inset-y-0 left-0 rounded-full" style={{ background: BUCKET_COLORS[x.bucket] }}
                  initial={{ width: 0 }} animate={{ width: `${Math.min(100, x.percent)}%` }} transition={{ duration: 0.9 }} />
                <span className="absolute -top-1 h-4 w-0.5 bg-ivory" style={{ left: `${x.target_percent}%` }} title="Target" />
              </div>
            </div>
          ))}
          <p className="text-[11px] text-taupe">White tick = target. Drift above ±5 points is worth rebalancing.</p>
        </div>
      </div>
    </Panel>
  );
}

function ProjectionPanel({ userId, a }: { userId: string; a: PortfolioAnalysis }) {
  const [sip, setSip] = useState(a.monthly_sip);
  const [stepUp, setStepUp] = useState(5);
  const [years, setYears] = useState(Math.min(30, Math.max(5, a.retirement.years_to_retire || 15)));
  const [lump, setLump] = useState(0);
  useEffect(() => setSip(a.monthly_sip), [a.monthly_sip]);
  const request = useDebounced({ sip, stepUp, years, lump }, 300);
  const projection = useQuery({
    queryKey: ["projection", userId, request, a.total_value],
    queryFn: () => projectInvestments(userId, { monthly_sip: request.sip, step_up: request.stepUp / 100, years: request.years, lump_sum: request.lump }),
    placeholderData: (prev) => prev,
  });
  const p = projection.data;
  return (
    <Panel title="Wealth projection" icon={LineChartIcon} className="lg:col-span-2" maxBody={false}
      subtitle="Monte Carlo: 1,500 simulated markets; band = 10th-90th percentile"
      action={projection.isFetching ? <Loader2 className="h-4 w-4 animate-spin text-gold" /> : undefined}>
      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <div className="flex flex-col gap-4">
          <NumberField label="Monthly SIP" unit="₹" value={sip} min={0} max={Math.max(100_000, a.monthly_sip * 3)} step={500} slider onChange={setSip} />
          <NumberField label="Yearly step-up" unit="%" value={stepUp} min={0} max={20} slider onChange={setStepUp} />
          <NumberField label="Years" unit="yrs" value={years} min={1} max={40} slider onChange={setYears} />
          <NumberField label="Extra lump sum today" unit="₹" value={lump} min={0} max={2_000_000} step={10_000} slider onChange={setLump} />
        </div>
        <div className="min-w-0">
          {!p ? (
            <div className="flex h-60 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-gold" /></div>
          ) : (
            <>
              <div className="mb-4 grid grid-cols-3 gap-3 text-center">
                {[
                  { label: "Cautious (p10)", value: p.final.p10 },
                  { label: "Likely (median)", value: p.final.median },
                  { label: "Strong (p90)", value: p.final.p90 },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl border border-gold/10 bg-ink/40 p-3">
                    <p className="text-[10px] tracking-widest text-taupe uppercase">{s.label}</p>
                    <p className="font-display text-lg font-semibold text-champagne">{lakh(s.value)}</p>
                  </div>
                ))}
              </div>
              <LineChart
                ariaLabel="Projected portfolio value by year"
                x={p.points.map((pt) => pt.year)}
                band={{ lo: p.points.map((pt) => pt.p10), hi: p.points.map((pt) => pt.p90), color: "rgb(212 175 55 / 0.16)" }}
                series={[
                  { label: "Median", color: "#D4AF37", values: p.points.map((pt) => pt.median) },
                  { label: "Amount invested", color: "#C9CED6", values: p.points.map((pt) => pt.invested), dashed: true, width: 1.5 },
                ]}
                formatY={lakh}
                formatX={(v) => `Y${v}`}
              />
              <p className="mt-3 text-xs text-taupe">
                At {formatPct(p.annual_return, 1)} expected return, {formatINR(p.final.invested)} invested could grow to about{" "}
                <span className="text-champagne">{formatINR(p.final.median)}</span> in {p.years} years
                ({(p.final.median / Math.max(1, p.final.invested)).toFixed(1)}x). Markets can underperform; the band shows the range.
              </p>
            </>
          )}
        </div>
      </div>
    </Panel>
  );
}

function RetirementPanel({ a }: { a: PortfolioAnalysis }) {
  const r = a.retirement;
  return (
    <Panel title="Retirement readiness" icon={Sunset} subtitle={`Retire at ${r.retirement_age} · ${r.years_to_retire} years to go`}>
      <div className="flex flex-col items-center gap-4">
        <ScoreRing value={Math.round(r.readiness_percent)} label="% funded" color={r.readiness_percent >= 80 ? "#7FB77E" : r.readiness_percent >= 50 ? "#E9B949" : "#E5534B"} size={130} />
        <div className="grid w-full grid-cols-2 gap-3 text-center text-xs">
          <div className="rounded-xl border border-gold/10 bg-ink/40 p-3">
            <p className="text-taupe">Corpus needed</p>
            <p className="font-mono text-ivory">{lakh(r.corpus_needed)}</p>
          </div>
          <div className="rounded-xl border border-gold/10 bg-ink/40 p-3">
            <p className="text-taupe">On track for</p>
            <p className="font-mono text-ivory">{lakh(r.projected_corpus)}</p>
          </div>
        </div>
        {r.gap > 0 ? (
          <p className="text-center text-sm text-taupe">
            Add about <span className="font-mono text-champagne">{formatINR(r.extra_monthly_sip_needed)}/month</span> (stepping up 5%/yr) to close a{" "}
            {lakh(r.gap)} gap.
          </p>
        ) : (
          <p className="text-center text-sm text-good">You are on track for your retirement corpus.</p>
        )}
        <p className="text-[11px] text-taupe/80">{r.assumptions}</p>
      </div>
    </Panel>
  );
}

function TaxPanel({ a }: { a: PortfolioAnalysis }) {
  return (
    <Panel title="Tax-saving room" icon={Receipt} subtitle="Old tax regime deductions used by your SIPs">
      <div className="flex flex-col gap-4">
        <Meter label="Section 80C (ELSS, PPF, EPF)" used={a.tax.section_80c.used} limit={a.tax.section_80c.limit} />
        <Meter label="Section 80CCD(1B) (NPS)" used={a.tax.section_80ccd_1b.used} limit={a.tax.section_80ccd_1b.limit} color="#C9CED6" />
        {a.tax.potential_extra_saving > 0 && (
          <p className="text-sm text-taupe">
            Using the remaining room could save about <span className="font-mono text-champagne">{formatINR(a.tax.potential_extra_saving)}</span> a year at a{" "}
            {formatPct(a.tax.marginal_rate, 1)} marginal rate.
          </p>
        )}
        <p className="text-[11px] text-taupe/80">{a.tax.note}</p>
      </div>
    </Panel>
  );
}

function PlanPanel({ a }: { a: PortfolioAnalysis }) {
  const p = a.plan;
  const max = Math.max(1, ...p.items.map((i) => i.monthly));
  return (
    <Panel title="Your monthly investment plan" icon={ListChecks} className="lg:col-span-2"
      subtitle={p.items.length ? `Invest ${formatINR(p.monthly_budget)}/month in this order${p.extra_needed ? ` · ${formatINR(p.extra_needed)} more than today` : ""}` : "What to do first"}>
      {p.items.length === 0 ? (
        <p className="text-sm text-warn">{p.note}</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {p.items.map((item, i) => (
            <li key={item.instrument} className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-full border border-gold/30 font-mono text-xs text-champagne">{i + 1}</span>
              <div className="min-w-0">
                <p className="text-sm text-ivory">{item.instrument}</p>
                <div className="mt-1 h-1.5 rounded-full bg-gold/10">
                  <motion.div className="h-full rounded-full" style={{ background: BUCKET_COLORS[item.bucket] }}
                    initial={{ width: 0 }} animate={{ width: `${(item.monthly / max) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.08 }} />
                </div>
                <p className="mt-1 text-xs text-taupe">{item.reason}</p>
              </div>
              <span className="font-mono text-sm text-champagne">{formatINR(item.monthly)}/mo</span>
            </li>
          ))}
          <li className="text-[11px] text-taupe/80">{p.note}</li>
        </ol>
      )}
    </Panel>
  );
}

function InsightsPanel({ a }: { a: PortfolioAnalysis }) {
  return (
    <Panel title="Adviser insights" icon={Info} subtitle="What a planner would flag first">
      <ul className="flex flex-col gap-3">
        {a.insights.length === 0 && <li className="text-sm text-good">No issues found. Keep your SIPs running and rebalance yearly.</li>}
        {a.insights.map((i) => (
          <li key={i.title} className={`rounded-xl border p-3 text-sm ${i.severity === "warning" ? "border-warn/30 bg-warn/5" : "border-gold/10 bg-ink/40"}`}>
            <p className="flex items-center gap-2 font-medium text-ivory">
              {i.severity === "warning" ? <AlertTriangle className="h-4 w-4 text-warn" /> : <Info className="h-4 w-4 text-gold" />} {i.title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-taupe">{i.detail}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function RebalancePanel({ a }: { a: PortfolioAnalysis }) {
  return (
    <Panel title="Rebalance plan" icon={Scale} subtitle="Moves that bring you back to target">
      {a.rebalance.length === 0 ? (
        <p className="text-sm text-taupe">{a.total_value ? "Your mix is within a few points of target." : "Add holdings to see a rebalance plan."}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {a.rebalance.map((r) => (
            <li key={r.bucket} className="flex items-center justify-between rounded-xl border border-gold/10 bg-ink/40 px-3 py-2 text-sm">
              <span className="flex items-center gap-2 text-ivory/90">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: BUCKET_COLORS[r.bucket] }} />
                {r.action === "add" ? "Add to" : "Trim"} {r.label}
              </span>
              <span className={`font-mono ${r.action === "add" ? "text-good" : "text-warn"}`}>{r.action === "add" ? "+" : "−"}{formatINR(r.amount)}</span>
            </li>
          ))}
          <li className="text-[11px] text-taupe">Prefer redirecting new SIPs over selling, to avoid tax and exit loads.</li>
        </ul>
      )}
      <div className="mt-5 flex flex-col gap-2">
        {a.score_components.map((c) => (
          <div key={c.key} className="flex items-center gap-3 text-xs">
            <span className="w-48 shrink-0 text-taupe">{c.label}</span>
            <div className="h-1.5 flex-1 rounded-full bg-gold/10">
              <motion.div className="h-full rounded-full bg-gold" initial={{ width: 0 }} animate={{ width: `${c.score}%` }} transition={{ duration: 0.8 }} />
            </div>
            <span className="w-10 text-right font-mono text-ivory">{Math.round(c.score)}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function HoldingsEditor({ userId, inputs, catalog }: { userId: string; inputs: InvestmentInputs; catalog: { type: AssetType; label: string; tax: string; ret: number }[] }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<InvestmentInputs>(inputs);
  useEffect(() => setDraft(inputs), [inputs]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(inputs);
  const save = useMutation({
    mutationFn: () => saveInvestments(userId, { ...draft, holdings: draft.holdings.filter((h) => h.value > 0 || h.monthly_sip > 0) }),
    onSuccess: (data) => {
      queryClient.setQueryData(["investments", userId], data);
      for (const key of ["goals", "future", "digest", "latest", "history", "notifications"]) void queryClient.invalidateQueries({ queryKey: [key, userId] });
    },
  });
  const setRow = (i: number, patch: Partial<Holding>) =>
    setDraft((d) => ({ ...d, holdings: d.holdings.map((h, j) => (j === i ? { ...h, ...patch } : h)) }));
  const info = (t: AssetType) => catalog.find((c) => c.type === t);

  return (
    <Panel title="Your holdings" icon={Landmark} className="lg:col-span-2" maxBody={false}
      subtitle="Current value and monthly SIP for each investment"
      action={
        <button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate()} className="btn-gold px-4 py-2 text-xs disabled:opacity-40">
          {save.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save
        </button>
      }>
      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <Segmented<RiskProfile | "auto">
          label="Risk profile"
          value={draft.risk_profile ?? "auto"}
          options={[{ value: "auto", label: "Auto" }, { value: "conservative", label: "Safe" }, { value: "moderate", label: "Balanced" }, { value: "aggressive", label: "Growth" }]}
          onChange={(v) => setDraft((d) => ({ ...d, risk_profile: v === "auto" ? null : v }))}
        />
        <NumberField label="Retirement age" value={draft.retirement_age} min={40} max={75} onChange={(v) => setDraft((d) => ({ ...d, retirement_age: Number.isFinite(v) ? v : 60 }))} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="text-left text-[10px] tracking-widest text-taupe uppercase">
              <th className="pb-2 font-medium">Type</th>
              <th className="pb-2 font-medium">Name</th>
              <th className="pb-2 font-medium">Value ₹</th>
              <th className="pb-2 font-medium">SIP ₹/mo</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {draft.holdings.map((h, i) => (
              <tr key={i} className="border-t border-gold/10">
                <td className="py-2 pr-2">
                  <select value={h.type} onChange={(e) => setRow(i, { type: e.target.value as AssetType })} title={info(h.type)?.tax}
                    className="w-full rounded-lg border border-gold/15 bg-ink/60 px-2 py-1.5 text-ivory outline-none focus:border-gold/60">
                    {catalog.map((c) => <option key={c.type} value={c.type}>{c.label}</option>)}
                  </select>
                </td>
                <td className="py-2 pr-2">
                  <input value={h.name} maxLength={80} placeholder={info(h.type)?.label} onChange={(e) => setRow(i, { name: e.target.value })}
                    className="w-full rounded-lg border border-gold/15 bg-ink/60 px-2 py-1.5 text-ivory outline-none focus:border-gold/60" />
                </td>
                <td className="py-2 pr-2">
                  <input type="number" min={0} value={h.value} onChange={(e) => setRow(i, { value: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full rounded-lg border border-gold/15 bg-ink/60 px-2 py-1.5 font-mono text-ivory outline-none focus:border-gold/60" />
                </td>
                <td className="py-2 pr-2">
                  <input type="number" min={0} value={h.monthly_sip} onChange={(e) => setRow(i, { monthly_sip: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full rounded-lg border border-gold/15 bg-ink/60 px-2 py-1.5 font-mono text-ivory outline-none focus:border-gold/60" />
                </td>
                <td className="py-2 text-right">
                  <button type="button" aria-label="Remove holding" onClick={() => setDraft((d) => ({ ...d, holdings: d.holdings.filter((_, j) => j !== i) }))}
                    className="rounded-lg p-1.5 text-taupe hover:text-risk">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" onClick={() => setDraft((d) => ({ ...d, holdings: [...d.holdings, { type: "index_fund", name: "", value: 0, monthly_sip: 0 }] }))}
        className="btn-ghost mt-3 px-3 py-1.5 text-xs">
        <Plus className="h-3.5 w-3.5" /> Add holding
      </button>
      {save.isError && <p className="mt-2 text-xs text-risk">{save.error.message}</p>}
    </Panel>
  );
}

function SipCalculator({ a }: { a: PortfolioAnalysis }) {
  const [target, setTarget] = useState(5_000_000);
  const [years, setYears] = useState(10);
  const [ret, setRet] = useState(Math.round(a.target_return * 1000) / 10);
  const need = useMemo(() => {
    const rm = (1 + ret / 100) ** (1 / 12) - 1;
    const n = years * 12;
    const unit = rm === 0 ? n : ((1 + rm) ** n - 1) / rm * (1 + rm);
    return Math.max(0, target / unit);
  }, [target, years, ret]);
  return (
    <Panel title="Goal SIP calculator" icon={Calculator} subtitle="How much to invest monthly to reach a number" className="lg:col-span-2" maxBody={false}>
      <div className="grid items-end gap-5 md:grid-cols-[1fr_1fr_1fr_240px]">
        <NumberField label="Target amount" unit="₹" value={target} min={100_000} max={50_000_000} step={100_000} slider onChange={setTarget} />
        <NumberField label="Years" unit="yrs" value={years} min={1} max={40} slider onChange={setYears} />
        <NumberField label="Expected return" unit="%/yr" value={ret} min={4} max={15} step={0.5} slider onChange={setRet} />
        <div className="rounded-xl border border-gold/20 bg-gold/5 p-4 text-center">
          <p className="text-[10px] tracking-widest text-taupe uppercase">Monthly SIP needed</p>
          <p className="font-display text-2xl font-semibold text-metal">{formatINR(Math.round(need))}</p>
          <p className="text-xs text-taupe">You invest {formatINR(Math.round(need * years * 12))} in total; growth covers the rest.</p>
        </div>
      </div>
    </Panel>
  );
}

export function Investments() {
  const userId = useCurrentUser();
  const finance = useLatestSnapshot(userId).data?.finance;
  const data = useQuery({
    queryKey: ["investments", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      try {
        return await getInvestments(userId!);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
  });

  if (!userId || data.data === null) {
    return (
      <div className="glass mx-auto mt-10 max-w-xl p-10 text-center">
        <ScanLine className="mx-auto h-12 w-12 text-gold" />
        <h2 className="mt-5 font-display text-2xl font-semibold text-metal">Calibrate a twin first</h2>
        <Link to="/onboard" className="btn-gold mt-8">Calibrate twin</Link>
      </div>
    );
  }
  if (data.isError) return <div className="glass p-8 text-center text-taupe">Could not load investments: {data.error.message}</div>;
  if (!data.data) return <div className="glass h-96 animate-pulse" aria-busy />;
  const { analysis: a, investment_inputs, catalog } = data.data;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <motion.div className="flex min-w-0 flex-col gap-5" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.06 } } }}>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Portfolio" value={lakh(a.total_value)} sub={`${a.holding_count} holding${a.holding_count === 1 ? "" : "s"}`} icon={Landmark} />
          <Stat label="Monthly SIP" value={formatINR(a.monthly_sip)} sub={`${formatPct(a.sip_rate)} of income (aim 20%)`} icon={TrendingUp} />
          <Stat label="Expected return" value={formatPct(a.expected_return, 1)} sub={`Volatility ${formatPct(a.volatility, 1)}`} icon={LineChartIcon} />
          <Stat label="Net worth" value={lakh(a.net_worth)} sub="Savings + investments" icon={PieChart} />
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Panel title="Investment score" icon={TrendingUp} subtitle="Allocation, discipline, diversification, safety net, risk">
            <div className="flex flex-col items-center gap-4">
              <ScoreRing value={a.investment_score} label="Investment health" />
              {finance && finance.investment_bonus !== undefined && (
                <Link to="/twin/finance" className="rounded-xl border border-good/30 bg-good/5 px-3 py-2 text-center text-xs text-taupe hover:border-good/60">
                  Adds <span className="font-mono text-good">+{finance.investment_bonus}</span> to your financial stability
                  ({finance.stability_base} → <span className="text-champagne">{finance.financial_stability_score}</span>)
                  {finance.liquid_investments ? <> and {formatINR(finance.liquid_investments)} of liquid funds count toward your emergency fund</> : null}.
                </Link>
              )}
            </div>
          </Panel>
          <InsightsPanel a={a} />
          <PlanPanel a={a} />
          <AllocationPanel a={a} />
          <RebalancePanel a={a} />
          <ProjectionPanel userId={userId} a={a} />
          <RetirementPanel a={a} />
          <TaxPanel a={a} />
          <SipCalculator a={a} />
          <HoldingsEditor userId={userId} inputs={investment_inputs} catalog={catalog} />
        </div>
        <p className="text-[11px] text-taupe/80">{a.disclaimer}</p>
      </motion.div>
      <ChatDrawer domain="investments" title="Investment chat" subtitle="Your SEBI-style adviser, using this portfolio" />
    </div>
  );
}
