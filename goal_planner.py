"""
goal_planner.py -- reverse-plan money and health goals into monthly targets and track progress.

Health pace limits follow common clinical guidance (about 0.5-1 kg/week weight loss,
HbA1c falling roughly 1 point per 3 months with treatment); they are planning guard-rails,
not prescriptions.
"""

from __future__ import annotations

import math
from datetime import date

from investment_twin import required_sip

MONEY_METRICS = {
    "net_worth": {"label": "Savings + investments", "unit": "₹"},
    "savings_balance": {"label": "Savings balance", "unit": "₹"},
    "portfolio": {"label": "Investment portfolio", "unit": "₹"},
}
HEALTH_METRICS = {
    "weight_kg": {"label": "Weight", "unit": "kg", "max_monthly": 4.0},
    "ap_hi": {"label": "Systolic blood pressure", "unit": "mmHg", "max_monthly": 5.0},
    "hba1c": {"label": "HbA1c", "unit": "%", "max_monthly": 0.35},
    "blood_glucose_level": {"label": "Fasting glucose", "unit": "mg/dL", "max_monthly": 10.0},
}


def months_between(start: date, end: date) -> int:
    return max(0, (end.year - start.year) * 12 + end.month - start.month - (end.day < start.day))


def _add_months(start: date, months: int) -> date:
    y, m = divmod(start.month - 1 + months, 12)
    return date(start.year + y, m + 1, min(start.day, 28))


def current_value(metric: str, health_inputs: dict, health_profile: dict, finance_inputs: dict, portfolio_total: float):
    if metric == "savings_balance":
        return float(finance_inputs.get("savings_balance", 0))
    if metric == "portfolio":
        return float(portfolio_total)
    if metric == "net_worth":
        return float(finance_inputs.get("savings_balance", 0)) + float(portfolio_total)
    if metric == "hba1c":
        value = health_inputs.get("hba1c") or ((health_profile or {}).get("diabetes_risk") or {}).get("hba1c")
        return float(value) if value is not None else None
    value = health_inputs.get(metric)
    return float(value) if value is not None else None


def plan_goal(goal: dict, current: float | None, disposable: float, expected_return: float, today: date | None = None) -> dict:
    """Required monthly pace, feasibility, milestones and progress for one stored goal."""
    today = today or date.today()
    target_date = date.fromisoformat(goal["target_date"])
    created = date.fromisoformat(goal.get("created_on") or today.isoformat())
    start, target = float(goal["start_value"]), float(goal["target_value"])
    total_months = max(1, months_between(created, target_date))
    months_left = max(1, months_between(today, target_date))
    elapsed = min(total_months, months_between(created, today))
    now = current if current is not None else start

    span = target - start
    progress = 1.0 if span == 0 else max(0.0, min(1.0, (now - start) / span))
    expected_progress = elapsed / total_months
    remaining = target - now
    done = (span >= 0 and now >= target) or (span < 0 and now <= target)

    plan: dict = {"months_left": months_left, "progress": round(progress, 3),
                  "expected_progress": round(expected_progress, 3), "current_value": round(now, 2), "achieved": done}
    if goal["kind"] == "money":
        annual = expected_return if months_left >= 36 else 0.065
        monthly = 0.0 if done else required_sip(target, months_left / 12, annual, current=max(0.0, now))
        ratio = monthly / disposable if disposable > 0 else math.inf
        status = "achieved" if done else "achievable" if ratio <= 0.6 else "stretch" if ratio <= 1 else "unrealistic"
        suggestion = None
        if status == "unrealistic" and disposable > 0:
            for extra in range(1, 361):
                need = required_sip(target, (months_left + extra) / 12, expected_return, current=max(0.0, now))
                if need <= disposable * 0.6:
                    suggestion = {"months": months_left + extra, "date": _add_months(today, months_left + extra).isoformat(),
                                  "monthly": round(need)}
                    break
        plan.update({"required_monthly": round(monthly), "share_of_free_cash": round(ratio, 3) if math.isfinite(ratio) else None,
                     "assumed_return": annual, "status": status, "suggestion": suggestion,
                     "advice": "Automate this amount as a SIP on salary day." if status in ("achievable", "stretch") else
                               "Extend the date, lower the target or free up cash first." if status == "unrealistic" else
                               "Goal reached - consider moving the money to a safer fund."})
        rm = (1 + annual) ** (1 / 12) - 1
        path, balance = [], start
        sip = required_sip(target, total_months / 12, annual, current=max(0.0, start))
        for m in range(total_months + 1):
            if m:
                balance = (balance + sip) * (1 + rm)
            path.append(balance)
    else:
        meta = HEALTH_METRICS[goal["metric"]]
        pace = abs(remaining) / months_left
        limit = meta["max_monthly"]
        status = "achieved" if done else "achievable" if pace <= 0.6 * limit else "stretch" if pace <= limit else "too_fast"
        safe_months = math.ceil(abs(remaining) / (0.6 * limit)) if remaining else 0
        plan.update({"required_monthly_change": round(pace, 2), "safe_monthly_limit": limit, "status": status,
                     "suggestion": ({"months": safe_months, "date": _add_months(today, safe_months).isoformat()}
                                    if status == "too_fast" else None),
                     "advice": {"weight_kg": "Aim for a 500 kcal/day deficit and 150 min/week of brisk activity.",
                                "ap_hi": "Cut salt below 5 g/day, follow DASH meals and check BP weekly.",
                                "hba1c": "Re-test HbA1c every 3 months and review medicines with your doctor.",
                                "blood_glucose_level": "Limit refined carbs, walk after meals and log fasting sugar."}[goal["metric"]]})
        path = [start + span * m / total_months for m in range(total_months + 1)]

    step = max(1, math.ceil(len(path) / 36))
    plan["milestones"] = [{"month": m, "date": _add_months(created, m).isoformat(), "target": round(v, 2)}
                          for m, v in enumerate(path) if m % step == 0 or m == len(path) - 1]
    plan["on_track"] = done or progress + 0.05 >= expected_progress
    return plan
