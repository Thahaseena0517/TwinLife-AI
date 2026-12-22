"""
digest.py -- habit check-in streaks and the weekly digest.

Formed habits feed back into the twin through the normal life-event pipeline, so they are
recorded in the timeline and can be undone like any other update.
"""

from __future__ import annotations

from datetime import date, timedelta

HABITS: dict[str, dict] = {
    "walk": {"label": "Walk or exercise 30 min", "domain": "health",
             "forms": {"days": 21, "field": "active", "value": 1, "summary": "Habit formed: exercising 30 min daily for 21 days"}},
    "no_smoking": {"label": "Smoke-free day", "domain": "health",
                   "forms": {"days": 30, "field": "smoke", "value": 0, "summary": "Habit formed: 30 smoke-free days"}},
    "no_alcohol": {"label": "Alcohol-free day", "domain": "health",
                   "forms": {"days": 30, "field": "alco", "value": 0, "summary": "Habit formed: 30 alcohol-free days"}},
    "sleep": {"label": "Slept 7+ hours", "domain": "health"},
    "veggies": {"label": "5 servings of fruit & veg", "domain": "health"},
    "meditate": {"label": "10 min meditation", "domain": "health"},
    "no_impulse": {"label": "No impulse spending", "domain": "finance"},
    "track_spend": {"label": "Logged today's spending", "domain": "finance"},
}


def streaks(days: set[date], today: date | None = None, window: int = 30) -> dict:
    """Current streak (may end today or yesterday), best streak and a ``window``-day grid."""
    today = today or date.today()
    current, cursor = 0, today if today in days else today - timedelta(days=1)
    while cursor in days:
        current += 1
        cursor -= timedelta(days=1)
    best, run, previous = 0, 0, None
    for d in sorted(days):
        run = run + 1 if previous and d - previous == timedelta(days=1) else 1
        best, previous = max(best, run), d
    grid = [{"date": (today - timedelta(days=i)).isoformat(), "done": (today - timedelta(days=i)) in days}
            for i in range(window - 1, -1, -1)]
    return {"current": current, "best": best, "total": len(days), "done_today": today in days, "grid": grid}


def habit_summary(checkins: dict[str, set[date]], formed: set[str], today: date | None = None) -> list[dict]:
    out = []
    for key, meta in HABITS.items():
        s = streaks(checkins.get(key, set()), today)
        forms = meta.get("forms")
        out.append({"key": key, "label": meta["label"], "domain": meta["domain"], **s,
                    "forms_after": forms["days"] if forms else None, "formed": key in formed,
                    "twin_effect": f"Sets {forms['field']} in your health twin after {forms['days']} days" if forms else None})
    return out


def habit_event(key: str, streak: int) -> dict | None:
    """The life event a habit produces once its streak reaches the forming threshold."""
    forms = HABITS[key].get("forms")
    if not forms or streak < forms["days"]:
        return None
    return {"type": "habit", "summary": forms["summary"], "commitment": None, "needs": None, "log": False,
            "ops": [{"domain": "health", "field": forms["field"], "mode": "set", "value": forms["value"]}],
            "domains": ["health"], "habit_key": key}


def _score_change(label: str, before, after) -> dict | None:
    if before is None or after is None or before == after:
        return None
    return {"label": label, "before": before, "after": after, "delta": round(after - before, 1)}


def suggested_action(profiles: dict) -> dict:
    h, f, i = profiles["health"], profiles["finance"], profiles["insurance"]
    scores = {"health": h.get("overall_health_score") or 0, "finance": f.get("financial_stability_score") or 0,
              "insurance": i.get("insurance_adequacy_score") or 0}
    weakest = min(scores, key=scores.get)
    if weakest == "health":
        if (h.get("bmi") or 0) > 25:
            text = "Walk 30 minutes on 5 days this week and swap one fried meal a day for dal, salad or fruit."
        elif h.get("hypertension_stage") not in (None, "Normal", "Elevated"):
            text = "Keep salt under 5 g/day this week and log your blood pressure every morning."
        else:
            text = "Check in on your habits daily this week to keep your health streaks going."
    elif weakest == "finance":
        if (f.get("emergency_fund_months") or 0) < 6:
            gap = max(0.0, 6 * (f.get("monthly_expenses") or 0) - (f.get("savings_balance") or 0))
            text = f"Move ₹{min(gap, max(0.0, f.get('disposable_income') or 0) * 0.5):,.0f} into your emergency fund this week."
        else:
            text = "Set up or raise an automatic SIP on salary day so free cash doesn't drift into spending."
    else:
        cost = i.get("estimated_future_cost") or 0
        text = f"Compare health top-up plans that lift your cover toward ₹{max(cost, 1_000_000):,.0f}."
    return {"domain": weakest, "score": scores[weakest], "text": text}


def build_digest(latest: dict, week_ago: dict | None, dues: list[dict], goals: list[dict], habits: list[dict],
                 today: date | None = None) -> dict:
    today = today or date.today()
    iso = today.isocalendar()
    changes = []
    if week_ago:
        pairs = (
            ("Health score", week_ago["health"].get("overall_health_score"), latest["health"].get("overall_health_score")),
            ("Stability score", week_ago["finance"].get("financial_stability_score"), latest["finance"].get("financial_stability_score")),
            ("Insurance score", week_ago["insurance"].get("insurance_adequacy_score"), latest["insurance"].get("insurance_adequacy_score")),
            ("Free cash / month", round(week_ago["finance"].get("disposable_income", 0)), round(latest["finance"].get("disposable_income", 0))),
            ("Savings", round(week_ago["finance"].get("savings_balance", 0)), round(latest["finance"].get("savings_balance", 0))),
        )
        changes = [c for c in (_score_change(*p) for p in pairs) if c]
    horizon = (today + timedelta(days=7)).isoformat()
    upcoming = [d for d in dues if d["status"] in ("overdue", "expired", "missing", "outstanding")
                or (d.get("due_date") and d["due_date"] <= horizon)]
    action = suggested_action(latest)
    active_streaks = [h for h in habits if h["current"] > 0]
    headline = (f"{len(changes)} score change{'s' if len(changes) != 1 else ''} this week" if changes
                else "A steady week - no score changes")
    return {
        "week": f"{iso[0]}-W{iso[1]:02d}",
        "generated_on": today.isoformat(),
        "headline": headline,
        "changes": changes,
        "dues": upcoming[:6],
        "goals": [{"name": g["name"], "progress": g["plan"]["progress"], "status": g["plan"]["status"],
                   "on_track": g["plan"]["on_track"]} for g in goals],
        "streaks": [{"label": h["label"], "current": h["current"], "best": h["best"]} for h in active_streaks],
        "action": action,
    }
