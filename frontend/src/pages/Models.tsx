import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, Cpu, Info, Minus, ShieldAlert } from "lucide-react";
import { LineChart } from "../components/charts/LineChart";
import { Panel } from "../components/dashboard/Panel";
import { getModelCards } from "../lib/api";
import { FEATURE_LABELS } from "../lib/format";
import type { ModelCard } from "../lib/types";

function StatBox({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-gold/15 bg-ink/40 p-3 text-center">
      <p className="text-[10px] tracking-widest text-taupe uppercase">{label}</p>
      <p className="mt-1 font-display text-xl font-semibold text-champagne">{value}</p>
      {hint && <p className="mt-0.5 text-[10px] text-taupe">{hint}</p>}
    </div>
  );
}

function directionMeta(dir: number) {
  if (dir > 0) return { label: "Raises risk", icon: ArrowUp, cls: "border-risk/35 bg-risk/10 text-risk" };
  if (dir < 0) return { label: "Lowers risk", icon: ArrowDown, cls: "border-good/35 bg-good/10 text-good" };
  return { label: "Free", icon: Minus, cls: "border-gold/20 bg-ink/40 text-taupe" };
}

function ModelCardView({ card }: { card: ModelCard }) {
  const cal = [...card.calibration].sort((a, b) => a.predicted - b.predicted);
  const xs = cal.map((c) => Math.round(c.predicted * 1000) / 10);
  const observed = cal.map((c) => Math.round(c.observed * 1000) / 10);
  const ideal = cal.map((c) => Math.round(c.predicted * 1000) / 10);
  const constraints = Object.entries(card.monotonic_constraints ?? {});
  const violations = Object.entries(card.direction_violations ?? {});
  const totalViolations = violations.reduce((sum, [, count]) => sum + count, 0);
  const trainedDate = Number.isNaN(Date.parse(card.trained_at)) ? card.trained_at : new Date(card.trained_at).toLocaleString();

  return (
    <Panel
      title={card.model}
      icon={Cpu}
      subtitle={`${card.algorithm} · ${card.dataset ?? "held-out test set"} · trained ${trainedDate}`}
      maxBody={false}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatBox label="ROC-AUC" value={card.metrics.roc_auc.toFixed(3)} hint="Ranking quality" />
          <StatBox label="PR-AUC" value={card.metrics.pr_auc.toFixed(3)} hint="Precision–recall" />
          <StatBox label="Brier score" value={card.metrics.brier.toFixed(3)} hint="Lower is better" />
          <StatBox label="Accuracy" value={card.accuracy !== undefined ? `${(card.accuracy * 100).toFixed(1)}%` : "—"} />
          <StatBox label="F1 score" value={card.f1 !== undefined ? `${(card.f1 * 100).toFixed(1)}%` : "—"} />
          <StatBox label="CV ROC-AUC" value={card.cv_roc_auc != null ? card.cv_roc_auc.toFixed(3) : "—"} hint="3-fold tuning" />
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="min-w-0 rounded-2xl border border-gold/15 bg-ink/40 p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-widest text-champagne uppercase">Calibration curve</h3>
              <span className="text-[11px] text-taupe">
                Test set: {card.test_size.toLocaleString("en-IN")} rows · {(card.positive_rate * 100).toFixed(1)}% positive
              </span>
            </div>
            {cal.length > 1 ? (
              <LineChart
                ariaLabel={`Calibration curve for ${card.model}`}
                height={230}
                x={xs}
                yMin={0}
                yMax={100}
                series={[
                  { label: "Observed rate", color: "#D4AF37", values: observed },
                  { label: "Perfect calibration", color: "#9A9283", values: ideal, dashed: true, width: 1.5 },
                ]}
                formatY={(v) => `${v.toFixed(0)}%`}
                formatX={(v) => `${v.toFixed(0)}%`}
              />
            ) : (
              <p className="text-sm text-taupe">No calibration bins recorded for this model.</p>
            )}
            <p className="mt-2 text-[11px] text-taupe/80">
              Points near the dashed line mean predicted probabilities match actual held-out rates. Large gaps show where probabilities are over- or under-confident (for example due to class balancing).
            </p>
          </div>

          <div className="flex flex-col gap-4">
            {constraints.length > 0 && (
              <div className="rounded-2xl border border-gold/15 bg-ink/40 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold tracking-widest text-champagne uppercase">Clinical direction constraints</h3>
                  {violations.length > 0 && (
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      totalViolations === 0 ? "border-good/35 bg-good/10 text-good" : "border-warn/35 bg-warn/10 text-warn"
                    }`}>
                      <CheckCircle2 className="h-3 w-3" /> {totalViolations} violations
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {constraints.map(([feat, dir]) => {
                    const meta = directionMeta(dir);
                    const Icon = meta.icon;
                    return (
                      <span
                        key={feat}
                        title={`${FEATURE_LABELS[feat] ?? feat}: ${meta.label}`}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${meta.cls}`}
                      >
                        <Icon className="h-3 w-3" />
                        {FEATURE_LABELS[feat] ?? feat}
                      </span>
                    );
                  })}
                </div>
                <p className="mt-2.5 text-[11px] text-taupe/80">
                  Monotonic constraints prevent dataset confounding from flipping known risk directions (for example making smoking look protective).
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-gold/15 bg-ink/40 p-4">
              <h3 className="mb-2 text-xs font-semibold tracking-widest text-champagne uppercase">
                Input features ({card.features.length})
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {card.features.map((f) => (
                  <span key={f} className="rounded-lg border border-gold/15 bg-ink/60 px-2 py-0.5 font-mono text-[11px] text-ivory/85">
                    {FEATURE_LABELS[f] ?? f}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {card.params && (
          <details className="rounded-xl border border-gold/15 bg-ink/40 px-4 py-3 text-xs text-taupe">
            <summary className="cursor-pointer font-medium text-champagne">Model hyperparameters</summary>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono sm:grid-cols-3 lg:grid-cols-4">
              {Object.entries(card.params).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="truncate text-taupe">{k}</dt>
                  <dd className="truncate text-ivory/90">{Array.isArray(v) ? `[${v.join(", ")}]` : String(v)}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
      </div>
    </Panel>
  );
}

export function Models() {
  const cards = useQuery({ queryKey: ["model-cards"], queryFn: getModelCards, staleTime: 60_000 });

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-5">
      <div className="glass flex items-start gap-3 p-4 text-xs text-taupe">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
        <p className="leading-relaxed">
          Both models are trained on public cross-sectional datasets (existing disease status, not future-event cohorts). These metrics are internal held-out test results—not external clinical validation, diagnoses, or validated future-risk probabilities. Always consult a clinician for medical decisions.
        </p>
      </div>

      {cards.isPending && (
        <div className="flex flex-col gap-5" aria-busy>
          <div className="glass h-80 animate-pulse" />
          <div className="glass h-80 animate-pulse" />
        </div>
      )}

      {cards.isError && (
        <div className="glass flex items-center gap-3 p-6 text-sm text-risk">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          Could not load model cards: {cards.error.message}
        </div>
      )}

      {cards.data && cards.data.cards.length === 0 && (
        <div className="glass flex items-center gap-3 p-8 text-sm text-taupe">
          <Info className="h-5 w-5 text-gold" />
          No model cards found in <code className="font-mono text-champagne">models/*_card.json</code>. Retrain with{" "}
          <code className="font-mono text-champagne">training/train_cardio_model.py</code> or{" "}
          <code className="font-mono text-champagne">training/train_diabetes_model.py --balanced</code>.
        </div>
      )}

      {cards.data?.cards.map((card) => (
        <ModelCardView key={card.model} card={card} />
      ))}
    </motion.div>
  );
}
