import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, CalendarRange, Flame, Lightbulb, Loader2, Send, Target } from "lucide-react";
import { Link } from "react-router-dom";
import { ApiError, getDigest, sendDigest } from "../../lib/api";
import { formatINR } from "../../lib/format";

const TWIN_PATH = { health: "/twin/health", finance: "/twin/finance", insurance: "/twin/insurance" } as const;

/** This week's summary: score moves, dues, goals, streaks and one action. */
export function DigestCard({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const digest = useQuery({
    queryKey: ["digest", userId],
    queryFn: async () => {
      try {
        return (await getDigest(userId)).digest;
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
  });
  const send = useMutation({
    mutationFn: () => sendDigest(userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications", userId] }),
  });
  const d = digest.data;
  if (digest.isPending) return <div className="glass h-40 animate-pulse" />;
  if (!d) return null;
  const money = (label: string) => /cash|savings/i.test(label);

  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="glass relative overflow-hidden p-5">
      <header className="relative mb-4 flex flex-wrap items-center gap-3">
        <CalendarRange className="h-5 w-5 text-gold" />
        <div className="flex-1">
          <h2 className="font-display text-lg font-semibold text-ivory">Weekly digest · {d.week}</h2>
          <p className="text-xs text-taupe">{d.headline}</p>
        </div>
        <button type="button" onClick={() => send.mutate()} disabled={send.isPending || send.data?.created === false} className="btn-ghost px-3 py-1.5 text-xs disabled:opacity-50">
          {send.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          {send.data ? (send.data.created ? "Saved to alerts" : "Already in alerts") : "Save to alerts"}
        </button>
      </header>

      <div className="relative grid gap-4 md:grid-cols-2">
        <div>
          <p className="mb-2 text-[10px] font-semibold tracking-widest text-champagne uppercase">This week</p>
          {d.changes.length === 0 ? (
            <p className="text-sm text-taupe">No score changes since last week.</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-sm">
              {d.changes.map((c) => (
                <li key={c.label} className="flex justify-between gap-2">
                  <span className="text-ivory/90">{c.label}</span>
                  <span className={`flex items-center gap-1 font-mono ${c.delta >= 0 ? "text-good" : "text-risk"}`}>
                    {c.delta >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                    {money(c.label) ? `${formatINR(c.before)} → ${formatINR(c.after)}` : `${c.before} → ${c.after}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {d.dues.length > 0 && (
            <>
              <p className="mt-4 mb-2 text-[10px] font-semibold tracking-widest text-champagne uppercase">Due in the next 7 days</p>
              <ul className="flex flex-col gap-1 text-sm">
                {d.dues.map((due) => (
                  <li key={`${due.title}-${due.due_date}`} className="flex justify-between gap-2">
                    <span className="truncate text-ivory/90">{due.title}</span>
                    <span className="shrink-0 font-mono text-warn">{formatINR(due.amount)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <Link to={TWIN_PATH[d.action.domain]} className="rounded-xl border border-gold/30 bg-gold/10 p-3 text-sm text-ivory transition-colors hover:border-gold/60">
            <p className="mb-1 flex items-center gap-2 text-[10px] font-semibold tracking-widest text-champagne uppercase">
              <Lightbulb className="h-3.5 w-3.5 text-gold" /> One thing to do this week
            </p>
            {d.action.text}
          </Link>
          {d.goals.length > 0 && (
            <div>
              <p className="mb-1 flex items-center gap-2 text-[10px] font-semibold tracking-widest text-champagne uppercase"><Target className="h-3.5 w-3.5" /> Goals</p>
              {d.goals.map((g) => (
                <div key={g.name} className="flex items-center gap-2 text-xs">
                  <span className="w-28 truncate text-taupe">{g.name}</span>
                  <div className="h-1.5 flex-1 rounded-full bg-gold/10">
                    <div className="h-full rounded-full bg-gold" style={{ width: `${Math.round(g.progress * 100)}%` }} />
                  </div>
                  <span className={g.on_track ? "text-good" : "text-warn"}>{Math.round(g.progress * 100)}%</span>
                </div>
              ))}
            </div>
          )}
          {d.streaks.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {d.streaks.map((s) => (
                <span key={s.label} className="flex items-center gap-1 rounded-full border border-gold/20 px-2 py-0.5 text-[11px] text-taupe">
                  <Flame className="h-3 w-3 text-gold" /> {s.label} · {s.current}d
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
}
