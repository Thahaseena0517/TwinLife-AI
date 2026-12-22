import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Save, Trash2, Umbrella } from "lucide-react";
import { useEffect, useState } from "react";
import { Panel } from "../dashboard/Panel";
import { toast } from "../Toaster";
import { savePolicies } from "../../lib/api";
import { useRefreshTwin } from "../../lib/queries";
import type { Policy, PolicyType } from "../../lib/types";

const POLICY_OPTIONS: { type: PolicyType; label: string }[] = [
  { type: "vehicle", label: "Vehicle" },
  { type: "life", label: "Life / Term" },
  { type: "health_topup", label: "Health Top-Up" },
  { type: "home", label: "Home" },
  { type: "travel", label: "Travel" },
  { type: "gadget", label: "Gadget" },
  { type: "other", label: "Other" },
];

const normalize = (list: Policy[]): Policy[] =>
  list.map((p) => ({
    type: p.type,
    name: p.name.trim(),
    cover: Math.max(0, Number(p.cover) || 0),
    premium: Math.max(0, Number(p.premium) || 0),
    renewal_date: p.renewal_date || null,
    renewal_confirmed: Boolean(p.renewal_date && p.renewal_confirmed),
  }));

export function PoliciesEditor({
  userId,
  policies,
  className = "",
}: {
  userId: string;
  policies: Policy[];
  className?: string;
}) {
  const queryClient = useQueryClient();
  const refreshTwin = useRefreshTwin(userId);
  const [draft, setDraft] = useState<Policy[]>(() => normalize(policies));

  useEffect(() => {
    setDraft(normalize(policies));
  }, [policies]);

  const dirty = JSON.stringify(normalize(draft)) !== JSON.stringify(normalize(policies));
  const hasBlankName = draft.some((p) => p.name.trim().length === 0);

  const save = useMutation({
    mutationFn: () => savePolicies(userId, normalize(draft)),
    onSuccess: (data) => {
      queryClient.setQueryData(["latest", userId], data.snapshot);
      refreshTwin();
      toast("Policies saved", {
        tone: "success",
        body: `${data.policies.length} non-health polic${data.policies.length === 1 ? "y" : "ies"} updated and re-assessed.`,
      });
    },
  });

  const updateRow = (idx: number, patch: Partial<Policy>) =>
    setDraft((rows) => rows.map((row, i) => (i === idx ? { ...row, ...patch } : row)));

  const addRow = () =>
    setDraft((rows) => [
      ...rows,
      { type: "vehicle", name: "", cover: 0, premium: 0, renewal_date: null, renewal_confirmed: false },
    ]);

  return (
    <Panel
      title="Manage policies"
      icon={Umbrella}
      accent="text-insurance"
      className={className}
      maxBody={false}
      subtitle="Add, edit or remove non-health policies and confirm renewal dates (health cover stays in calibration)"
      action={
        <button
          type="button"
          disabled={!dirty || hasBlankName || save.isPending}
          onClick={() => save.mutate()}
          className="btn-gold px-4 py-2 text-xs disabled:opacity-40"
        >
          {save.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save policies
        </button>
      }
    >
      {draft.length === 0 ? (
        <p className="mb-3 text-sm text-taupe">
          No non-health policies recorded yet. Add a car, bike, term life, home, travel or gadget policy below.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="text-left text-[10px] tracking-widest text-taupe uppercase">
                <th className="pb-2 font-medium">Type</th>
                <th className="pb-2 font-medium">Policy name</th>
                <th className="pb-2 font-medium">Cover ₹</th>
                <th className="pb-2 font-medium">Premium ₹/yr</th>
                <th className="pb-2 font-medium">Renewal date</th>
                <th className="pb-2 text-center font-medium">Confirmed</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {draft.map((p, i) => (
                <tr key={i} className="border-t border-gold/10">
                  <td className="py-2 pr-2">
                    <select
                      aria-label={`Policy ${i + 1} type`}
                      value={p.type}
                      onChange={(e) => updateRow(i, { type: e.target.value as PolicyType })}
                      className="w-full rounded-lg border border-gold/15 bg-ink/60 px-2 py-1.5 text-ivory outline-none focus:border-gold/60"
                    >
                      {POLICY_OPTIONS.map((opt) => (
                        <option key={opt.type} value={opt.type}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      aria-label={`Policy ${i + 1} name`}
                      value={p.name}
                      maxLength={80}
                      placeholder="e.g. Car insurance"
                      onChange={(e) => updateRow(i, { name: e.target.value })}
                      className={`w-full rounded-lg border bg-ink/60 px-2 py-1.5 text-ivory outline-none focus:border-gold/60 ${
                        p.name.trim().length === 0 ? "border-risk/60" : "border-gold/15"
                      }`}
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      aria-label={`Policy ${i + 1} cover`}
                      type="number"
                      min={0}
                      step={1000}
                      value={p.cover}
                      onChange={(e) => updateRow(i, { cover: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-28 rounded-lg border border-gold/15 bg-ink/60 px-2 py-1.5 font-mono text-ivory outline-none focus:border-gold/60"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      aria-label={`Policy ${i + 1} annual premium`}
                      type="number"
                      min={0}
                      step={100}
                      value={p.premium}
                      onChange={(e) => updateRow(i, { premium: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-28 rounded-lg border border-gold/15 bg-ink/60 px-2 py-1.5 font-mono text-ivory outline-none focus:border-gold/60"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      aria-label={`Policy ${i + 1} renewal date`}
                      type="date"
                      value={p.renewal_date ?? ""}
                      onChange={(e) => {
                        const date = e.target.value || null;
                        updateRow(i, { renewal_date: date, renewal_confirmed: Boolean(date) });
                      }}
                      className="rounded-lg border border-gold/15 bg-ink/60 px-2 py-1.5 text-xs text-ivory outline-none focus:border-gold/60 [color-scheme:dark]"
                    />
                  </td>
                  <td className="py-2 text-center">
                    <input
                      aria-label={`Policy ${i + 1} renewal confirmed`}
                      type="checkbox"
                      disabled={!p.renewal_date}
                      checked={Boolean(p.renewal_date && p.renewal_confirmed)}
                      onChange={(e) => updateRow(i, { renewal_confirmed: e.target.checked })}
                      className="h-4 w-4 cursor-pointer accent-[#d4af37] disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      aria-label={`Remove policy ${p.name || i + 1}`}
                      onClick={() => setDraft((rows) => rows.filter((_, j) => j !== i))}
                      className="rounded-lg p-1.5 text-taupe hover:text-risk"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={addRow} className="btn-ghost px-3 py-1.5 text-xs">
          <Plus className="h-3.5 w-3.5" /> Add policy
        </button>
        {hasBlankName && <p className="text-xs text-risk">Give each policy a name before saving.</p>}
      </div>
      {save.isError && <p className="mt-2 text-xs text-risk">{save.error.message}</p>}
      <p className="mt-3 text-[11px] text-taupe/80">
        Only policies with a confirmed renewal date trigger renewal alerts on the Alerts page.
      </p>
    </Panel>
  );
}
