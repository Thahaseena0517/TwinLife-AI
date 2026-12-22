"""
cascade_engine.py -- show how one life event ripples across the health, insurance and finance twins.

Each preset is applied to a copy of the inputs (nothing is saved). Premium loadings, out-of-pocket
costs and recovery periods are typical Indian market figures used for illustration.
"""

from __future__ import annotations

from copy import deepcopy
from typing import Callable

from investment_twin import fv_sip

PRESETS: dict[str, dict] = {
    "diabetes": {
        "label": "Diagnosed with type 2 diabetes", "icon": "droplet",
        "health": {"conditions+": "diabetes", "hba1c": 7.5, "blood_glucose_level": 160, "gluc": 3},
        "monthly_cost": 2500, "premium_loading": 0.25, "one_time": 8000,
        "notes": ["Medicines, strips and quarterly tests typically cost ₹2,000-3,000/month.",
                  "Insurers usually load renewals or new policies 20-30% for diabetes, often with a waiting period."],
    },
    "heart_attack": {
        "label": "Heart attack treated with angioplasty", "icon": "heart",
        "health": {"conditions+": "heart_attack", "active": 0},
        "monthly_cost": 4000, "premium_loading": 0.5, "one_time": 350_000, "claim": True, "income_months_lost": 2,
        "notes": ["Angioplasty with one stent typically costs ₹2.5-4 lakh in a private hospital.",
                  "Cardiac history commonly adds a 50%+ loading, or a decline, on new health cover."],
    },
    "start_smoking": {
        "label": "Started smoking daily", "icon": "flame",
        "health": {"smoke": 1}, "variable_cost": 3000, "premium_loading": 0.5,
        "notes": ["Tobacco users pay roughly 50-100% more for term and health cover."],
    },
    "job_loss": {
        "label": "Lost job (6 months to re-employ at 90% pay)", "icon": "briefcase",
        "income_months_lost": 6, "income_factor": 0.9,
        "notes": ["Employer group health cover usually ends with the job.",
                  "Six months of expenses and EMIs come out of savings while searching."],
    },
    "car_loan": {
        "label": "New car on a ₹15,000/month 5-year loan", "icon": "car",
        "emi": 15000, "one_time": 200_000, "extra_premium": 20_000,
        "notes": ["₹2 lakh down payment plus about ₹20,000/yr motor insurance."],
    },
    "salary_hike": {
        "label": "20% salary hike", "icon": "trending-up", "income_factor": 1.2,
        "notes": ["Putting at least half the raise into SIPs avoids lifestyle creep."],
    },
    "hospitalisation": {
        "label": "Hospitalised for 5 days (₹2 lakh bill)", "icon": "hospital",
        "one_time": 200_000, "claim": True, "copay": 0.1, "premium_loading": 0.1,
        "notes": ["Non-payables and co-pay usually leave 10-15% of a cashless bill to the patient.",
                  "A claim resets the no-claim bonus on renewal."],
    },
    "new_baby": {
        "label": "New baby in the family", "icon": "baby",
        "monthly_cost": 15000, "extra_premium": 12_000,
        "notes": ["Childcare, food and medical costs average ₹10,000-20,000/month in cities.",
                  "Adding a dependent raises the life cover you need and the family-floater premium."],
    },
}
HORIZON_YEARS = 10
LONG_TERM_RETURN = 0.10


def preset_list() -> list[dict]:
    return [{"key": k, "label": v["label"], "icon": v["icon"]} for k, v in PRESETS.items()]


def _apply(preset: dict, health: dict, finance: dict, insurance: dict) -> tuple[dict, dict, dict, dict]:
    h, f, i = deepcopy(health), deepcopy(finance), deepcopy(insurance)
    for field, value in preset.get("health", {}).items():
        if field == "conditions+":
            h["conditions"] = sorted({*h.get("conditions", []), value})
        else:
            h[field] = value
    premium_before = float(i.get("annual_premium", 0))
    premium_after = premium_before * (1 + preset.get("premium_loading", 0)) + preset.get("extra_premium", 0)
    i["annual_premium"] = premium_after
    f["fixed_expenses"] += preset.get("monthly_cost", 0) + (premium_after - premium_before) / 12
    f["variable_expenses"] += preset.get("variable_cost", 0)
    f["emis"] += preset.get("emi", 0)

    one_time = float(preset.get("one_time", 0))
    claimable = one_time if preset.get("claim") else 0.0
    covered = min(claimable * (1 - preset.get("copay", 0)), float(i.get("sum_insured", 0)))
    out_of_pocket = one_time - covered
    lost_months = preset.get("income_months_lost", 0)
    burn = lost_months * (finance["fixed_expenses"] + finance["variable_expenses"] + finance["emis"]) \
        if preset.get("income_factor", 1) < 1 else lost_months * finance["income"]
    f["savings_balance"] = max(0.0, f["savings_balance"] - out_of_pocket - burn)
    f["income"] = max(1.0, f["income"] * preset.get("income_factor", 1))
    i["annual_income"] = f["income"] * 12
    money = {"one_time": one_time, "covered": round(covered), "out_of_pocket": round(out_of_pocket),
             "income_lost": round(burn), "premium_before": round(premium_before), "premium_after": round(premium_after)}
    return h, f, i, money


def run_cascade(key: str, health: dict, finance: dict, insurance: dict, run_twins: Callable[[dict, dict, dict], dict]) -> dict:
    preset = PRESETS[key]
    before = run_twins(health, finance, insurance)
    h, f, i, money = _apply(preset, health, finance, insurance)
    after = run_twins(h, f, i)
    hb, ha = before["health"], after["health"]
    fb, fa = before["finance"], after["finance"]
    ib, ia = before["insurance"], after["insurance"]

    def pct(p: dict | None) -> float | None:
        return round(p["probability"] * 100, 1) if p and p.get("probability") is not None else None

    corpus_before = fv_sip(max(0.0, fb["disposable_income"]) * 0.5, LONG_TERM_RETURN, HORIZON_YEARS)
    corpus_after = fv_sip(max(0.0, fa["disposable_income"]) * 0.5, LONG_TERM_RETURN, HORIZON_YEARS)

    def metric(label, b, a, unit="", better="higher"):
        return {"label": label, "before": b, "after": a, "unit": unit, "better": better}

    nodes = [
        {"id": "event", "domain": "event", "title": preset["label"], "metrics": [], "notes": preset["notes"]},
        {"id": "health", "domain": "health", "title": "Health twin", "metrics": [
            metric("Health score", hb.get("overall_health_score"), ha.get("overall_health_score")),
            metric("CVD model estimate", pct(hb.get("cardio_risk")), pct(ha.get("cardio_risk")), "%", "lower"),
            metric("Diabetes model estimate", pct(hb.get("diabetes_risk")), pct(ha.get("diabetes_risk")), "%", "lower"),
        ]},
        {"id": "insurance", "domain": "insurance", "title": "Insurance twin", "metrics": [
            metric("Annual premium", money["premium_before"], money["premium_after"], "₹", "lower"),
            metric("Projected 5-yr medical cost", round(ib.get("estimated_future_cost", 0)), round(ia.get("estimated_future_cost", 0)), "₹", "lower"),
            metric("Adequacy score", ib.get("insurance_adequacy_score"), ia.get("insurance_adequacy_score")),
        ]},
        {"id": "cash", "domain": "finance", "title": "Monthly cash flow", "metrics": [
            metric("Free cash / month", round(fb["disposable_income"]), round(fa["disposable_income"]), "₹"),
            metric("Debt-to-income", round(fb["dti_ratio"] * 100, 1), round(fa["dti_ratio"] * 100, 1), "%", "lower"),
            metric("Monthly income", round(fb["monthly_income"]), round(fa["monthly_income"]), "₹"),
        ]},
        {"id": "savings", "domain": "finance", "title": "Savings & stability", "metrics": [
            metric("Savings balance", round(fb["savings_balance"]), round(fa["savings_balance"]), "₹"),
            metric("Emergency fund", round(fb["emergency_fund_months"], 1), round(fa["emergency_fund_months"], 1), "months"),
            metric("Stability score", fb["financial_stability_score"], fa["financial_stability_score"]),
        ]},
        {"id": "future", "domain": "finance", "title": f"{HORIZON_YEARS}-year wealth", "metrics": [
            metric("Corpus from investing half the free cash", round(corpus_before), round(corpus_after), "₹"),
        ]},
    ]
    for node in nodes:
        node["metrics"] = [m for m in node["metrics"] if m["before"] is not None or m["after"] is not None]
    edges = [
        {"from": "event", "to": "health", "label": "changes risk factors"},
        {"from": "health", "to": "insurance", "label": "higher risk -> premium loading" if money["premium_after"] > money["premium_before"] else "same premium"},
        {"from": "insurance", "to": "cash", "label": "premium & costs hit monthly budget"},
        {"from": "cash", "to": "savings", "label": "less to save / one-time bills"},
        {"from": "savings", "to": "future", "label": "compounds over 10 years"},
    ]
    return {"preset": key, "label": preset["label"], "money": money, "nodes": nodes, "edges": edges,
            "corpus_delta": round(corpus_after - corpus_before),
            "disclaimer": "Illustrative ripple using typical costs and loadings; nothing was saved to your twin."}
