import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  Dna,
  HeartPulse,
  Info,
  Link2,
  Loader2,
  Plus,
  Save,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Panel } from "../components/dashboard/Panel";
import { NumberField, Segmented } from "../components/ui/Fields";
import { ScoreRing } from "../components/ui/ScoreRing";
import { toast } from "../components/Toaster";
import { addHouseholdMember, ApiError, deleteHouseholdMember, getHousehold, saveHousehold } from "../lib/api";
import { formatINR, formatPct } from "../lib/format";
import { dtiTone, efTone, type Tone } from "../lib/formulas";
import type { HouseholdAnalysis, HouseholdConfig, HouseholdMember, RelationType } from "../lib/types";
import { useCurrentUser } from "../lib/user";

const TONE_TEXT: Record<Tone, string> = { good: "text-good", warn: "text-warn", risk: "text-risk" };

const RELATIONS: { value: RelationType; label: string }[] = [
  { value: "spouse", label: "Spouse / Partner" },
  { value: "parent", label: "Parent" },
  { value: "child", label: "Child" },
  { value: "sibling", label: "Sibling" },
  { value: "other", label: "Other dependent" },
];

const RIDERS = ["Critical Illness Rider", "Diabetes Care Rider", "Hospital Cash Rider", "Personal Accident Rider"];
const CONDITIONS: { code: string; label: string }[] = [
  { code: "hypertension", label: "Hypertension" },
  { code: "diabetes", label: "Diabetes" },
  { code: "heart_disease", label: "Heart disease" },
  { code: "heart_attack", label: "Heart attack" },
  { code: "stroke", label: "Stroke" },
  { code: "kidney_disease", label: "Kidney disease" },
  { code: "cancer", label: "Cancer" },
];

const RELATION_LABEL: Record<RelationType, string> = {
  self: "Self",
  spouse: "Spouse / Partner",
  parent: "Parent",
  child: "Child",
  sibling: "Sibling",
  other: "Dependent",
};

function FloaterEditor({
  userId,
  config,
  analysis,
}: {
  userId: string;
  config: HouseholdConfig;
  analysis: HouseholdAnalysis;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<HouseholdConfig>(config);
  useEffect(() => setDraft(config), [config]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(config);

  const save = useMutation({
    mutationFn: () => saveHousehold(userId, draft),
    onSuccess: (data) => {
      queryClient.setQueryData(["household", userId], data);
      toast("Household cover saved", { tone: "success", body: "Combined floater adequacy updated." });
    },
  });

  const ins = analysis.insurance;
  const covPct = ins.coverage_adequacy_ratio === null ? 100 : Math.min(100, ins.coverage_adequacy_ratio * 100);
  const heldLower = new Set(draft.floater_riders.map((r) => r.toLowerCase()));

  return (
    <Panel
      title="Shared family floater & cover"
      icon={ShieldCheck}
      accent="text-insurance"
      subtitle="Leave floater sum insured at ₹0 to sum individual policies instead"
      maxBody={false}
      action={
        <button
          type="button"
          disabled={!dirty || !draft.name.trim() || save.isPending}
          onClick={() => save.mutate()}
          className="btn-gold px-4 py-2 text-xs disabled:opacity-40"
        >
          {save.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save
        </button>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="flex flex-col gap-2 text-xs font-medium tracking-wide text-taupe uppercase sm:col-span-1">
            Household name
            <input
              value={draft.name}
              maxLength={100}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              className="rounded-xl border border-gold/15 bg-ink/60 px-3 py-2.5 text-sm text-ivory normal-case outline-none focus:border-gold/60"
            />
          </label>
          <NumberField
            label="Floater sum insured"
            unit="₹"
            value={draft.floater_sum_insured}
            min={0}
            step={100_000}
            onChange={(v) => setDraft((d) => ({ ...d, floater_sum_insured: Number.isFinite(v) ? Math.max(0, v) : 0 }))}
          />
          <NumberField
            label="Floater annual premium"
            unit="₹/yr"
            value={draft.floater_annual_premium}
            min={0}
            step={1000}
            onChange={(v) => setDraft((d) => ({ ...d, floater_annual_premium: Number.isFinite(v) ? Math.max(0, v) : 0 }))}
          />
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-[11px] font-medium tracking-wide text-taupe uppercase">Riders on shared policy</legend>
          <div className="flex flex-wrap gap-2">
            {RIDERS.map((rider) => {
              const held = draft.floater_riders.includes(rider);
              return (
                <button
                  key={rider}
                  type="button"
                  aria-pressed={held}
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      floater_riders: held ? d.floater_riders.filter((r) => r !== rider) : [...d.floater_riders, rider],
                    }))
                  }
                  className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                    held ? "border-gold bg-gold/15 text-champagne" : "border-gold/15 text-taupe hover:border-gold/40"
                  }`}
                >
                  {rider}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="rounded-xl border border-gold/15 bg-ink/40 p-4">
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-taupe">
              Effective cover ({ins.using_floater ? "family floater" : "individual sum"}) vs projected 5-yr household medical cost
            </span>
            <span className={`font-mono ${covPct >= 100 ? "text-good" : "text-risk"}`}>
              {ins.coverage_adequacy_ratio === null ? "Full" : formatPct(ins.coverage_adequacy_ratio)}
            </span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-gold/10">
            <motion.div
              className="h-full rounded-full"
              style={{ background: "linear-gradient(90deg, #8C6A1F, #C9CED6)" }}
              initial={{ width: 0 }}
              animate={{ width: `${covPct}%` }}
              transition={{ duration: 0.9 }}
            />
          </div>
          <p className="mt-2 text-xs text-taupe">
            {formatINR(ins.effective_cover)} cover vs {formatINR(ins.estimated_future_cost)} projected cost · household life cover{" "}
            <span className="font-mono text-ivory">{formatINR(ins.life_cover_total)}</span> / {formatINR(ins.life_cover_recommended)} (10× combined income)
          </p>
          {ins.recommended_riders.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {ins.recommended_riders.map((r) => {
                const ok = heldLower.has(r.toLowerCase());
                return (
                  <span
                    key={r}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] ${
                      ok ? "border-good/35 text-good" : "border-risk/45 text-risk"
                    }`}
                  >
                    {ok ? <Check className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />} {r}
                  </span>
                );
              })}
            </div>
          )}
        </div>
        {save.isError && <p className="text-xs text-risk">{save.error.message}</p>}
      </div>
    </Panel>
  );
}

function AddMemberForm({
  userId,
  availableTwins,
  onDone,
}: {
  userId: string;
  availableTwins: string[];
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const otherTwins = availableTwins.filter((id) => id !== userId);
  const [source, setSource] = useState<"inline" | "link">(otherTwins.length > 0 ? "link" : "inline");
  const [relation, setRelation] = useState<RelationType>("parent");
  const [name, setName] = useState("");
  const [linkedId, setLinkedId] = useState(otherTwins[0] ?? "");
  const [age, setAge] = useState(58);
  const [conditions, setConditions] = useState<string[]>([]);
  const [income, setIncome] = useState(0);
  const [fixed, setFixed] = useState(0);
  const [variable, setVariable] = useState(0);
  const [emis, setEmis] = useState(0);
  const [savings, setSavings] = useState(0);

  const add = useMutation({
    mutationFn: () =>
      addHouseholdMember(
        userId,
        source === "link"
          ? {
              relation,
              display_name: name.trim() || linkedId,
              linked_user_id: linkedId,
            }
          : {
              relation,
              display_name: name.trim() || RELATION_LABEL[relation],
              age: Number.isFinite(age) ? age : null,
              conditions,
              monthly_income: Number.isFinite(income) ? income : 0,
              monthly_fixed_expenses: Number.isFinite(fixed) ? fixed : 0,
              monthly_variable_expenses: Number.isFinite(variable) ? variable : 0,
              monthly_emis: Number.isFinite(emis) ? emis : 0,
              savings_balance: Number.isFinite(savings) ? savings : 0,
            },
      ),
    onSuccess: (data) => {
      queryClient.setQueryData(["household", userId], data);
      toast("Family member added", { tone: "success", body: "Household totals and advisor family-history context updated." });
      onDone();
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        add.mutate();
      }}
      className="glass flex flex-col gap-4 p-5"
    >
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 font-display text-sm font-semibold tracking-[0.18em] text-champagne uppercase">
          <UserPlus className="h-4 w-4 text-gold" /> Add family member
        </h3>
        <button type="button" onClick={onDone} className="btn-ghost px-3 py-1 text-xs">
          Cancel
        </button>
      </div>

      <Segmented
        label="How to add"
        value={source}
        options={[
          { value: "link", label: "Link existing twin" },
          { value: "inline", label: "Quick details" },
        ]}
        onChange={setSource}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-2 text-xs font-medium tracking-wide text-taupe uppercase">
          Relationship
          <select
            value={relation}
            onChange={(e) => setRelation(e.target.value as RelationType)}
            className="rounded-xl border border-gold/15 bg-ink/60 px-3 py-2.5 text-sm text-ivory normal-case outline-none focus:border-gold/60"
          >
            {RELATIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-xs font-medium tracking-wide text-taupe uppercase">
          Display name
          <input
            value={name}
            maxLength={80}
            placeholder={relation === "parent" ? "e.g. Father / Mother" : relation === "spouse" ? "e.g. Priya" : "e.g. Aarav"}
            onChange={(e) => setName(e.target.value)}
            className="rounded-xl border border-gold/15 bg-ink/60 px-3 py-2.5 text-sm text-ivory normal-case outline-none focus:border-gold/60"
          />
        </label>
      </div>

      {source === "link" ? (
        otherTwins.length === 0 ? (
          <p className="rounded-xl border border-gold/20 bg-ink/40 p-3 text-xs text-taupe">
            No other calibrated twins found yet. Calibrate another profile on <Link to="/onboard" className="text-champagne underline">Calibrate Twin</Link> (or load demo personas from Ctrl+K), or switch to <strong className="text-champagne">Quick details</strong>.
          </p>
        ) : (
          <label className="flex flex-col gap-2 text-xs font-medium tracking-wide text-taupe uppercase">
            Select calibrated twin profile
            <select
              value={linkedId}
              onChange={(e) => setLinkedId(e.target.value)}
              className="rounded-xl border border-gold/15 bg-ink/60 px-3 py-2.5 font-mono text-sm text-ivory normal-case outline-none focus:border-gold/60"
            >
              {otherTwins.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>
        )
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <NumberField label="Age" unit="years" value={age} min={0} max={120} onChange={setAge} />
            <NumberField label="Monthly income" unit="₹" value={income} min={0} step={1000} onChange={setIncome} />
            <NumberField label="Savings balance" unit="₹" value={savings} min={0} step={5000} onChange={setSavings} />
            <NumberField label="Fixed expenses" unit="₹/mo" value={fixed} min={0} step={500} onChange={setFixed} />
            <NumberField label="Variable expenses" unit="₹/mo" value={variable} min={0} step={500} onChange={setVariable} />
            <NumberField label="Loan EMIs" unit="₹/mo" value={emis} min={0} step={500} onChange={setEmis} />
          </div>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-xs font-medium tracking-wide text-taupe uppercase">
              Medical history / conditions (optional)
            </legend>
            <div className="flex flex-wrap gap-2">
              {CONDITIONS.map(({ code, label }) => {
                const held = conditions.includes(code);
                return (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={held}
                    onClick={() =>
                      setConditions((prev) => (held ? prev.filter((c) => c !== code) : [...prev, code]))
                    }
                    className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                      held ? "border-risk/60 bg-risk/15 text-ivory" : "border-gold/15 text-taupe hover:border-gold/40"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </>
      )}

      {add.isError && <p className="text-xs text-risk">{add.error.message}</p>}
      <div className="flex justify-end">
        <button
          type="submit"
          disabled={add.isPending || (source === "link" && !linkedId)}
          className="btn-gold px-5 py-2 text-sm disabled:opacity-40"
        >
          {add.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Add member
        </button>
      </div>
    </form>
  );
}

function MemberRow({ member, onDelete, busy }: { member: HouseholdMember; onDelete?: () => void; busy: boolean }) {
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-gold/15 bg-ink/40 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-display text-sm font-semibold text-ivory">{member.display_name}</span>
        <span className="rounded-full border border-gold/25 bg-gold/10 px-2 py-0.5 text-[10px] tracking-wider text-champagne uppercase">
          {RELATION_LABEL[member.relation]}
        </span>
        {member.is_linked && (
          <span className="inline-flex items-center gap-1 rounded-full border border-insurance/30 px-2 py-0.5 text-[10px] text-insurance">
            <Link2 className="h-3 w-3" /> {member.linked_user_id}
          </span>
        )}
        {member.age !== null && <span className="text-xs text-taupe">{member.age} yrs</span>}
        {onDelete && (
          <button
            type="button"
            disabled={busy}
            aria-label={`Remove ${member.display_name}`}
            onClick={onDelete}
            className="ml-auto rounded-lg p-1 text-taupe hover:text-risk disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs text-taupe">
        <span>Income: <span className="text-ivory">{formatINR(member.income)}/mo</span></span>
        <span>EMIs: <span className="text-ivory">{formatINR(member.emis)}/mo</span></span>
        <span>Savings: <span className="text-ivory">{formatINR(member.savings_balance)}</span></span>
        <span>5-yr med cost: <span className="text-champagne">{formatINR(member.estimated_medical_cost)}</span></span>
        {member.health_score !== null && <span>Health: <span className="text-health">{member.health_score}</span></span>}
        {member.stability_score !== null && <span>Stability: <span className="text-finance">{member.stability_score}</span></span>}
      </div>

      {member.conditions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {member.conditions.map((c) => (
            <span key={c} className="rounded-full border border-risk/35 bg-risk/10 px-2 py-0.5 text-[10px] text-risk capitalize">
              {c.replace(/_/g, " ")}
            </span>
          ))}
        </div>
      )}
    </li>
  );
}

export function Family() {
  const userId = useCurrentUser();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);

  const query = useQuery({
    queryKey: ["household", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      try {
        return await getHousehold(userId!);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
  });

  const remove = useMutation({
    mutationFn: (memberId: number) => deleteHouseholdMember(userId!, memberId),
    onSuccess: (data) => {
      queryClient.setQueryData(["household", userId], data);
      toast("Member removed", { tone: "info" });
    },
  });

  if (!userId || query.data === null) {
    return (
      <div className="glass mx-auto mt-10 max-w-xl p-10 text-center">
        <ScanLine className="mx-auto h-12 w-12 text-gold" />
        <h2 className="mt-5 font-display text-2xl font-semibold text-metal">Calibrate a twin first</h2>
        <Link to="/onboard" className="btn-gold mt-8">Calibrate twin</Link>
      </div>
    );
  }
  if (query.isError) return <div className="glass p-8 text-center text-risk">Could not load household: {query.error.message}</div>;
  if (!query.data) return <div className="glass h-96 animate-pulse" aria-busy />;

  const { household, analysis: a, available_twins } = query.data;
  const f = a.finance;
  const fh = a.family_history;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-5">
      <div className="glass flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gold/30 bg-gold/10">
            <Users className="h-5 w-5 text-gold" />
          </span>
          <div>
            <h2 className="font-display text-lg font-semibold text-ivory">{household.name}</h2>
            <p className="text-xs text-taupe">
              {a.member_count} member{a.member_count === 1 ? "" : "s"} · combined finances, shared floater cover, and family medical history fed into your AI Advisor
            </p>
          </div>
        </div>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className="btn-gold px-4 py-2 text-xs">
            <UserPlus className="h-4 w-4" /> Add family member
          </button>
        )}
      </div>

      <AnimatePresence>
        {adding && (
          <AddMemberForm userId={userId} availableTwins={available_twins} onDone={() => setAdding(false)} />
        )}
      </AnimatePresence>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="glass flex flex-col gap-1 p-5">
          <span className="text-[10px] tracking-widest text-taupe uppercase">Combined income</span>
          <span className="font-display text-2xl font-semibold text-ivory">{formatINR(f.monthly_income)}</span>
          <span className="text-xs text-taupe">Free cash {formatINR(f.disposable_income)}/mo</span>
        </div>
        <div className="glass flex flex-col gap-1 p-5">
          <span className="text-[10px] tracking-widest text-taupe uppercase">Combined DTI</span>
          <span className={`font-display text-2xl font-semibold ${TONE_TEXT[dtiTone(f.dti_ratio)]}`}>{formatPct(f.dti_ratio)}</span>
          <span className="text-xs text-taupe">EMIs {formatINR(f.monthly_emis)}/mo · target ≤ 36%</span>
        </div>
        <div className="glass flex flex-col gap-1 p-5">
          <span className="text-[10px] tracking-widest text-taupe uppercase">Combined savings</span>
          <span className="font-display text-2xl font-semibold text-champagne">{formatINR(f.savings_balance)}</span>
          <span className={`text-xs ${f.emergency_fund_months === null ? "text-good" : TONE_TEXT[efTone(f.emergency_fund_months)]}`}>
            {f.emergency_fund_months === null ? "∞" : `${f.emergency_fund_months} mo`} emergency buffer
          </span>
        </div>
        <div className="glass flex flex-col gap-1 p-5">
          <span className="text-[10px] tracking-widest text-taupe uppercase">Household net worth</span>
          <span className="font-display text-2xl font-semibold text-ivory">{formatINR(f.net_worth)}</span>
          <span className="text-xs text-taupe">Savings + linked investments</span>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Household health & wealth scores" icon={Wallet} accent="text-finance" subtitle="Pooled across all members">
          <div className="flex flex-wrap items-center justify-around gap-6 py-2">
            <ScoreRing value={f.financial_stability_score} label="Household stability" color="#D4AF37" />
            <ScoreRing value={a.insurance.insurance_adequacy_score} label="Floater adequacy" color="#C9CED6" />
          </div>
        </Panel>

        <Panel
          title="Family medical history"
          icon={Dna}
          accent="text-health"
          subtitle="Blood-relative conditions automatically feed your AI Advisor risk context"
          maxBody={false}
        >
          <div className="flex flex-col gap-3">
            {fh.genetic_conditions.length === 0 ? (
              <p className="text-sm text-taupe">
                No diagnosed blood-relative conditions recorded yet. Only <strong className="text-ivory">parent, sibling or child</strong> profiles with diagnosed conditions appear here (for example <span className="font-mono text-champagne">demo-rahul</span>, who has hypertension & diabetes). Spouse or other dependents appear under household care context.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {fh.genetic_conditions.map((g) => (
                  <li key={g.condition} className="rounded-xl border border-health/30 bg-health/5 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ivory">
                        <HeartPulse className="h-4 w-4 text-health" /> {g.label}
                      </span>
                      <span className="text-[11px] text-champagne">{g.members.join(", ")}</span>
                    </div>
                    {g.risk_note && <p className="mt-1 text-xs text-taupe">{g.risk_note}</p>}
                  </li>
                ))}
              </ul>
            )}

            {fh.observed_risk_signals && fh.observed_risk_signals.length > 0 && (
              <div className="rounded-xl border border-warn/30 bg-warn/5 p-3 text-xs">
                <p className="mb-1.5 font-semibold tracking-wider text-warn uppercase">
                  Measured risk signals (not diagnosed)
                </p>
                <ul className="space-y-1 text-ivory/85">
                  {fh.observed_risk_signals.map((s, idx) => (
                    <li key={`${s.member}-${idx}`}>
                      • <span className="text-champagne">{s.member}:</span> {s.signal}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {fh.household_care_conditions.length > 0 && (
              <div className="rounded-xl border border-gold/15 bg-ink/40 p-3 text-xs text-taupe">
                <p className="mb-1 font-semibold tracking-wider text-champagne uppercase">Household care context (non-genetic)</p>
                {fh.household_care_conditions.map((c) => (
                  <p key={c.condition}>• {c.label}: {c.members.join(", ")}</p>
                ))}
              </div>
            )}
          </div>
        </Panel>
      </div>

      <FloaterEditor userId={userId} config={household} analysis={a} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Household members" icon={Users} subtitle="Linked twins stay in sync automatically" maxBody={false}>
          <ul className="flex flex-col gap-3">
            {a.members.map((m) => (
              <MemberRow
                key={m.id ?? `self-${m.linked_user_id}`}
                member={m}
                busy={remove.isPending}
                onDelete={m.id !== null ? () => remove.mutate(m.id!) : undefined}
              />
            ))}
          </ul>
        </Panel>

        <Panel title="Household insights" icon={Info} subtitle="Cross-member risks & recommendations" maxBody={false}>
          <ul className="flex flex-col gap-3">
            {a.insights.length === 0 && (
              <li className="text-sm text-good">Your household looks well balanced.</li>
            )}
            {a.insights.map((ins) => (
              <li
                key={ins.title}
                className={`rounded-xl border p-3 text-sm ${
                  ins.severity === "warning" ? "border-warn/30 bg-warn/5" : "border-gold/15 bg-ink/40"
                }`}
              >
                <p className="flex items-center gap-2 font-medium text-ivory">
                  {ins.severity === "warning" ? (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-warn" />
                  ) : (
                    <Info className="h-4 w-4 shrink-0 text-gold" />
                  )}
                  {ins.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-taupe">{ins.detail}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <p className="text-[11px] text-taupe/75">{a.disclaimer}</p>
    </motion.div>
  );
}
