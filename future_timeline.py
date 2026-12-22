"""
future_timeline.py -- "Future you": project all three twin scores on the current path and on
an advice path, running the real twins (ML models included) at each horizon.

Drift assumptions are population averages for illustration: adults gain ~0.5 kg/yr, systolic BP
rises ~0.6 mmHg/yr, salaries grow ~7%/yr, living costs ~6%/yr and medical costs ~10%/yr.
"""

from __future__ import annotations

from copy import deepcopy
from typing import Callable

HORIZONS = (0, 1, 3, 5, 10, 20)
INCOME_GROWTH, COST_GROWTH, MEDICAL_INFLATION = 0.07, 0.06, 0.10
ASSUMPTIONS = [
    "Ageing is applied to the ML models at every horizon.",
    "Current path: +0.5 kg/yr weight, +0.6/+0.3 mmHg/yr blood pressure, habits unchanged.",
    "Income grows 7%/yr and living costs 6%/yr; existing EMIs end after 5 years.",
    "Current path saves 30% of free cash; the rest is lifestyle creep. Current SIPs continue.",
    "Health cover loses value at 10%/yr medical inflation unless it is raised.",
    "Advice path: BMI toward 23 (max 4 kg/yr), BP toward 120/80, no smoking or alcohol, active, savings rate at least 20%, "
    "all free cash invested at a balanced 10%/yr, cover kept at the projected need.",
]


def _toward(value: float, goal: float, step: float) -> float:
    return goal if abs(goal - value) <= step else value + step * (1 if goal > value else -1)


def _health_at(h: dict, years: int, improved: bool) -> dict:
    out = deepcopy(h)
    out["age"] = min(100, h["age"] + years)
    if not improved:
        out["weight_kg"] = h["weight_kg"] + 0.5 * years
        out["ap_hi"] = h["ap_hi"] + 0.6 * years
        out["ap_lo"] = h["ap_lo"] + 0.3 * years
        return out
    if not years:
        return out
    height = h["height_cm"] / 100
    bmi = h["weight_kg"] / height ** 2
    goal_weight = 23 * height ** 2 if bmi > 25 else 20 * height ** 2 if bmi < 18.5 else h["weight_kg"]
    out["weight_kg"] = round(_toward(h["weight_kg"], goal_weight, 4 * years), 1)
    out["ap_hi"] = round(_toward(h["ap_hi"], min(h["ap_hi"], 120), 5 * years))
    out["ap_lo"] = round(_toward(h["ap_lo"], min(h["ap_lo"], 80), 3 * years))
    out.update({"smoke": 0, "alco": 0, "active": 1,
                "cholesterol": max(1, h["cholesterol"] - 1), "gluc": max(1, h["gluc"] - 1)})
    glucose = h.get("blood_glucose_level", 90)
    out["blood_glucose_level"] = round(_toward(glucose, min(glucose, 95), 5 * years))
    if h.get("hba1c"):
        out["hba1c"] = round(_toward(h["hba1c"], min(h["hba1c"], 5.6), 0.3 * years), 1)
    return out


def project_future(
    health: dict, finance: dict, insurance: dict, run_twins: Callable[[dict, dict, dict], dict],
    portfolio_total: float = 0.0, monthly_sip: float = 0.0, expected_return: float = 0.10,
    required_cover: float | None = None,
) -> dict:
    """Year-by-year cash simulation to 20 years, with the twins run at each horizon on both paths."""
    paths: dict[str, list[dict]] = {}
    for name, improved in (("current", False), ("improved", True)):
        savings, portfolio = float(finance["savings_balance"]), float(portfolio_total)
        income, fixed, variable = float(finance["income"]), float(finance["fixed_expenses"]), float(finance["variable_expenses"])
        emis = float(finance["emis"])
        if improved:
            variable = max(0.0, min(variable, income * 0.8 - fixed))
        points = []
        for year in range(0, max(HORIZONS) + 1):
            if year:
                income *= 1 + INCOME_GROWTH
                fixed *= 1 + COST_GROWTH
                variable *= 1 + COST_GROWTH
                emi_now = emis if year <= 5 else 0.0
                free = max(0.0, (income - fixed - variable - emi_now) * 12)
                sip = monthly_sip * 12 * (1 + INCOME_GROWTH) ** year
                if improved:
                    target_buffer = 6 * (fixed + variable)
                    top_up = min(free, max(0.0, target_buffer - savings))
                    savings = savings * 1.035 + top_up
                    portfolio = portfolio * (1 + max(expected_return, 0.10)) + sip + (free - top_up)
                else:
                    savings = savings * 1.035 + 0.3 * free
                    portfolio = portfolio * (1 + expected_return) + sip
            if year not in HORIZONS:
                continue
            emi_now = emis if year <= 5 else 0.0
            f = {**finance, "income": income, "fixed_expenses": fixed, "variable_expenses": variable,
                 "emis": emi_now, "savings_balance": savings}
            if portfolio or monthly_sip:
                liquid = float((finance.get("_investments") or {}).get("liquid", 0))
                f["_investments"] = {"total": portfolio, "liquid": liquid,
                                     "monthly_sip": monthly_sip * (1 + INCOME_GROWTH) ** year}
            erosion = (1 + MEDICAL_INFLATION) ** year
            cover = insurance["sum_insured"] / erosion
            if improved and required_cover:
                cover = max(insurance["sum_insured"], required_cover)
            # Cover and income in today's rupees so the insurance twin's current-cost estimates stay comparable.
            i = {**insurance, "sum_insured": cover, "annual_income": income * 12 / (1 + COST_GROWTH) ** year}
            h = _health_at(health, year, improved)
            profiles = run_twins(h, f, i)
            hp, fp, ip = profiles["health"], profiles["finance"], profiles["insurance"]
            diabetes = hp.get("diabetes_risk") or {}
            points.append({
                "year": year, "age": h["age"],
                "health_score": hp.get("overall_health_score"),
                "stability_score": fp.get("financial_stability_score"),
                "insurance_score": ip.get("insurance_adequacy_score"),
                "cvd_risk": round((hp.get("cardio_risk") or {}).get("probability", 0) * 100, 1),
                "diabetes_risk": round(diabetes["probability"] * 100, 1) if diabetes.get("probability") is not None else None,
                "bmi": hp.get("bmi"), "weight_kg": round(h["weight_kg"], 1), "ap_hi": round(h["ap_hi"]),
                "savings": round(savings), "portfolio": round(portfolio), "net_worth": round(savings + portfolio),
                "real_net_worth": round((savings + portfolio) / (1 + COST_GROWTH) ** year),
                "monthly_income": round(income),
            })
        paths[name] = points

    improvements = []
    first = _health_at(health, 1, True)
    if first["weight_kg"] != health["weight_kg"]:
        improvements.append(f"Weight toward {_health_at(health, 20, True)['weight_kg']} kg (BMI ~23)")
    if health["ap_hi"] > 120:
        improvements.append("Blood pressure toward 120/80")
    if health.get("smoke"):
        improvements.append("Quit smoking")
    if health.get("alco"):
        improvements.append("Stop alcohol")
    if not health.get("active"):
        improvements.append("Exercise 150 min/week")
    if finance["variable_expenses"] > max(0.0, finance["income"] * 0.8 - finance["fixed_expenses"]):
        improvements.append("Cut variable spending to save 20% of income")
    improvements.append("Invest all free cash at ~10%/yr after a 6-month emergency fund")
    if required_cover and required_cover > insurance["sum_insured"]:
        improvements.append(f"Raise health cover to ₹{required_cover:,.0f}")
    return {"horizons": list(HORIZONS), "current": paths["current"], "improved": paths["improved"],
            "assumptions": ASSUMPTIONS, "improvements": improvements}
