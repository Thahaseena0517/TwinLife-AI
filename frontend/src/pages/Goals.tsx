import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarCheck, CheckCircle2, Flame, Loader2, Plus, ScanLine, Target, Trash2, Trophy } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { LineChart } from "../components/charts/LineChart";
import { Panel } from "../components/dashboard/Panel";
import { NumberField, Segmented } from "../components/ui/Fields";
import { toast } from "../components/Toaster";
import { createGoal, deleteGoal, getCheckins, getGoals, toggleCheckin } from "../lib/api";
import { formatINR } from "../lib/format";
import { useLatestSnapshot, useRefreshTwin } from "../lib/queries";
import type { Goal, GoalMetric, GoalStatus, Habit, NewGoal } from "../lib/types";
import { useCurrentUser } from "../lib/user";

const METRICS: { kind: "money" | "health"; metric: GoalMetric; label: string; unit: string; placeholder: number }[] = [
  { kind: "money", metric: "net_worth", label: "Savings + investments", unit: "₹", placeholder: 1_000_000 },
  { kind: "money", metric: "savings_balance", label: "Savings balance", unit: "₹", placeholder: 500_000 },
  { kind: "money", metric: "portfolio", label: "Investment portfolio", unit: "₹", placeholder: 1_000_000 },
  { kind: "health", metric: "weight_kg", label: "Weight", unit: "kg", placeholder: 70 },
  { kind: "health", metric: "ap_hi", label: "Systolic BP", unit: "mmHg", placeholder: 120 },
  { kind: "health", metric: "hba1c", label: "HbA1c", unit: "%", placeholder: 5.6 },
  { kind: "health", metric: "blood_glucose_level", label: "Fasting glucose", unit: "mg/dL", placeholder: 95 },
];

const STATUS: Record<GoalStatus, { label: string; cls: string }> = {
  achieved: { label: "Achieved", cls: "border-good/40 bg-good/10 text-good" },
  achievable: { label: "Achievable", cls: "border-good/40 bg-good/10 text-good" },
  stretch: { label: "Stretch", cls: "border-warn/40 bg-warn/10 text-warn" },
  unrealistic: { label: "Unrealistic", cls: "border-risk/40 bg-risk/10 text-risk" },
  too_fast: { label: "Too fast to be safe", cls: "border-risk/40 bg-risk/10 text-risk" },
};

const fmt = (unit: string, v: number) => (unit === "₹" ? formatINR(v) : `${v.toLocaleString("en-IN", { maximumFractionDigits: 1 })} ${unit}`);

function GoalCard({ goal, onDelete }: { goal: Goal; onDelete: () => void }) {
  const p = goal.plan;
  const pct = Math.round(p.progress * 100);
  const status = STATUS[p.status];
  return (
    <motion.article layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} className="glass flex flex-col gap-4 p-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-semibold text-ivory">{goal.name}</h3>
          <p className="text-xs text-taupe">
            {goal.metric_label}: {fmt(goal.unit, goal.start_value)} → {fmt(goal.unit, goal.target_value)} by {new Date(goal.target_date).toLocaleDateString()}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase ${status.cls}`}>{status.label}</span>
          <button type="button" aria-label={`Delete goal ${goal.name}`} onClick={onDelete} className="rounded-lg p-1 text-taupe hover:text-risk">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div>
        <div className="mb-1 flex justify-between text-xs">
          <span className="text-taupe">Now {fmt(goal.unit, p.current_value)}</span>
          <span className={p.on_track ? "text-good" : "text-warn"}>{pct}% done · {p.on_track ? "on track" : "behind plan"}</span>
        </div>
        <div className="relative h-3 overflow-hidden rounded-full bg-gold/10">
          <motion.div className="h-full rounded-full bg-gradient-to-r from-bronze via-gold to-champagne" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1 }} />
          <span className="absolute inset-y-0 w-0.5 bg-ivory/70" style={{ left: `${Math.round(p.expected_progress * 100)}%` }} title="Where the plan expects you today" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-center text-xs">
        <div className="rounded-xl border border-gold/10 bg-ink/40 p-3">
          <p className="text-taupe">{goal.kind === "money" ? "Invest each month" : "Change per month"}</p>
          <p className="font-mono text-base text-champagne">
            {goal.kind === "money" ? formatINR(p.required_monthly ?? 0) : `${p.required_monthly_change ?? 0} ${goal.unit}`}
          </p>
          {goal.kind === "health" && <p className="text-[10px] text-taupe">safe limit {p.safe_monthly_limit} {goal.unit}/mo</p>}
          {goal.kind === "money" && p.share_of_free_cash != null && <p className="text-[10px] text-taupe">{Math.round(p.share_of_free_cash * 100)}% of free cash</p>}
        </div>
        <div className="rounded-xl border border-gold/10 bg-ink/40 p-3">
          <p className="text-taupe">Time left</p>
          <p className="font-mono text-base text-champagne">{p.months_left} months</p>
        </div>
      </div>

      {p.milestones.length > 1 && (
        <LineChart
          ariaLabel={`Milestone path for ${goal.name}`}
          height={150}
          x={p.milestones.map((m) => m.month)}
          series={[{ label: "Planned path", color: "#D4AF37", values: p.milestones.map((m) => m.target) }]}
          formatY={(v) => (goal.unit === "₹" ? `₹${new Intl.NumberFormat("en-IN", { notation: "compact" }).format(v)}` : v.toFixed(goal.unit === "%" ? 1 : 0))}
          formatX={(v) => `M${v}`}
          yMin={Math.min(...p.milestones.map((m) => m.target)) * 0.97}
        />
      )}

      <p className="text-sm text-taupe">{p.advice}</p>
      {p.suggestion && (
        <p className="rounded-xl border border-warn/30 bg-warn/5 p-3 text-xs text-taupe">
          A realistic date is <span className="text-champagne">{new Date(p.suggestion.date).toLocaleDateString()}</span> ({p.suggestion.months} months)
          {p.suggestion.monthly !== undefined && <> at {formatINR(p.suggestion.monthly)}/month</>}.
        </p>
      )}
    </motion.article>
  );
}

function NewGoalForm({ userId, onDone }: { userId: string; onDone: () => void }) {
  const queryClient = useQueryClient();
  const nextYear = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
  const [goal, setGoal] = useState<NewGoal>({ name: "", kind: "money", metric: "net_worth", target_value: 1_000_000, target_date: nextYear });
  const create = useMutation({
    mutationFn: () => createGoal(userId, { ...goal, name: goal.name.trim() || METRICS.find((m) => m.metric === goal.metric)!.label }),
    onSuccess: (data) => {
      queryClient.setQueryData(["goals", userId], data);
      onDone();
    },
  });
  const options = METRICS.filter((m) => m.kind === goal.kind);
  const meta = METRICS.find((m) => m.metric === goal.metric)!;
  return (
    <form className="glass flex flex-col gap-4 p-5" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
      <h3 className="font-display text-sm font-semibold tracking-[0.18em] text-champagne uppercase">New goal</h3>
      <input value={goal.name} maxLength={80} onChange={(e) => setGoal({ ...goal, name: e.target.value })} placeholder="e.g. House down payment, Reach 70 kg"
        className="rounded-xl border border-gold/15 bg-ink/60 px-3 py-2.5 text-sm text-ivory outline-none focus:border-gold/60" aria-label="Goal name" />
      <Segmented label="Type" value={goal.kind} options={[{ value: "money", label: "Money" }, { value: "health", label: "Health" }]}
        onChange={(kind) => { const first = METRICS.find((m) => m.kind === kind)!; setGoal({ ...goal, kind, metric: first.metric, target_value: first.placeholder }); }} />
      <label className="flex flex-col gap-2 text-xs font-medium tracking-wide text-taupe uppercase">
        Measure
        <select value={goal.metric} onChange={(e) => { const m = METRICS.find((x) => x.metric === e.target.value)!; setGoal({ ...goal, metric: m.metric, target_value: m.placeholder }); }}
          className="rounded-xl border border-gold/15 bg-ink/60 px-3 py-2.5 text-sm text-ivory normal-case outline-none focus:border-gold/60">
          {options.map((m) => <option key={m.metric} value={m.metric}>{m.label}</option>)}
        </select>
      </label>
      <NumberField label="Target" unit={meta.unit} value={goal.target_value} step={meta.unit === "₹" ? 10_000 : 0.1} onChange={(v) => setGoal({ ...goal, target_value: v })} />
      <label className="flex flex-col gap-2 text-xs font-medium tracking-wide text-taupe uppercase">
        Target date
        <input type="date" value={goal.target_date} min={new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)}
          onChange={(e) => setGoal({ ...goal, target_date: e.target.value })}
          className="rounded-xl border border-gold/15 bg-ink/60 px-3 py-2.5 text-sm text-ivory outline-none focus:border-gold/60 [color-scheme:dark]" />
      </label>
      {create.isError && <p className="text-xs text-risk">{create.error.message}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={create.isPending || !Number.isFinite(goal.target_value)} className="btn-gold flex-1 py-2 text-sm disabled:opacity-50">
          {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Target className="h-4 w-4" />} Plan it
        </button>
        <button type="button" onClick={onDone} className="btn-ghost px-4 py-2 text-sm">Cancel</button>
      </div>
    </form>
  );
}

function HabitRow({ habit, onToggle, busy }: { habit: Habit; onToggle: (day?: string) => void; busy: boolean }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-gold/10 bg-ink/40 p-3">
      <div className="flex items-center justify-between gap-3">
        <button type="button" disabled={busy} onClick={() => onToggle()} aria-pressed={habit.done_today}
          className={`flex items-center gap-2 text-left text-sm transition-colors ${habit.done_today ? "text-good" : "text-ivory/90 hover:text-champagne"}`}>
          <CheckCircle2 className={`h-5 w-5 shrink-0 ${habit.done_today ? "fill-good/20" : "opacity-50"}`} />
          {habit.label}
        </button>
        <span className="flex items-center gap-3 text-xs">
          <span className={`flex items-center gap-1 font-mono ${habit.current ? "text-gold" : "text-taupe"}`}>
            <Flame className={`h-4 w-4 ${habit.current >= 7 ? "text-risk" : ""}`} /> {habit.current}
          </span>
          <span className="flex items-center gap-1 font-mono text-taupe" title="Best streak"><Trophy className="h-3.5 w-3.5" /> {habit.best}</span>
        </span>
      </div>
      <div className="flex gap-[3px]" role="group" aria-label={`${habit.label}: last 30 days`}>
        {habit.grid.map((d) => (
          <button key={d.date} type="button" disabled={busy} title={`${d.date}${d.done ? " ✓" : ""}`} aria-label={`${d.date} ${d.done ? "done" : "not done"}`}
            onClick={() => onToggle(d.date)}
            className={`h-4 flex-1 rounded-sm transition-colors ${d.done ? "bg-gold" : "bg-gold/10 hover:bg-gold/30"}`} />
        ))}
      </div>
      {habit.forms_after && (
        <p className="text-[11px] text-taupe">
          {habit.formed ? "Habit formed and recorded in your twin." : `${Math.max(0, habit.forms_after - habit.current)} more days to form this habit (it then updates your health twin if needed).`}
        </p>
      )}
    </div>
  );
}

export function Goals() {
  const userId = useCurrentUser();
  const latest = useLatestSnapshot(userId);
  const queryClient = useQueryClient();
  const refreshTwin = useRefreshTwin(userId);
  const [adding, setAdding] = useState(false);
  const goals = useQuery({ queryKey: ["goals", userId], queryFn: () => getGoals(userId!), enabled: Boolean(userId && latest.data) });
  const habits = useQuery({ queryKey: ["checkins", userId], queryFn: () => getCheckins(userId!), enabled: Boolean(userId && latest.data) });
  const remove = useMutation({
    mutationFn: (id: number) => deleteGoal(userId!, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["goals", userId] }),
  });
  const toggle = useMutation({
    mutationFn: ({ habit, day }: { habit: string; day?: string }) => toggleCheckin(userId!, habit, day),
    onSuccess: (data) => {
      queryClient.setQueryData(["checkins", userId], data);
      if (data.formed.length) {
        refreshTwin();
        void queryClient.invalidateQueries({ queryKey: ["goals", userId] });
        data.formed.forEach((f) => toast("Habit formed", { tone: "success", body: `${f.summary}. Your health twin was updated.` }));
      }
    },
  });

  if (!userId || latest.data === null) {
    return (
      <div className="glass mx-auto mt-10 max-w-xl p-10 text-center">
        <ScanLine className="mx-auto h-12 w-12 text-gold" />
        <h2 className="mt-5 font-display text-2xl font-semibold text-metal">Calibrate a twin first</h2>
        <Link to="/onboard" className="btn-gold mt-8">Calibrate twin</Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
      <section className="flex min-w-0 flex-col gap-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-taupe">Goals are reverse-planned into monthly targets and track themselves as your twin changes.</p>
          {!adding && (
            <button type="button" onClick={() => setAdding(true)} className="btn-gold shrink-0 px-4 py-2 text-sm">
              <Plus className="h-4 w-4" /> New goal
            </button>
          )}
        </div>
        <AnimatePresence>{adding && <NewGoalForm userId={userId} onDone={() => setAdding(false)} />}</AnimatePresence>
        {goals.isPending ? (
          <div className="glass h-60 animate-pulse" />
        ) : goals.data?.goals.length ? (
          <div className="grid gap-5 lg:grid-cols-2">
            <AnimatePresence>
              {goals.data.goals.map((g) => <GoalCard key={g.id} goal={g} onDelete={() => remove.mutate(g.id)} />)}
            </AnimatePresence>
          </div>
        ) : (
          !adding && (
            <div className="glass flex flex-col items-center gap-3 p-10 text-center">
              <Target className="h-10 w-10 text-gold" />
              <p className="text-sm text-taupe">No goals yet. Try “₹10 lakh in 3 years” or “Reach 70 kg by June”.</p>
            </div>
          )
        )}
      </section>
      <div className="min-w-0 xl:sticky xl:top-4 xl:self-start">
        <Panel title="Daily habits" icon={CalendarCheck} subtitle="Tap to check in · tap a day to fix a missed one">
          {habits.isPending ? (
            <div className="h-60 animate-pulse rounded-xl bg-gold/5" />
          ) : (
            <div className="flex flex-col gap-3">
              {habits.data?.habits.map((h) => (
                <HabitRow key={h.key} habit={h} busy={toggle.isPending} onToggle={(day) => toggle.mutate({ habit: h.key, day })} />
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
