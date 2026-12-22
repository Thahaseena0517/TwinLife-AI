"""
household_twin.py
Family / Household Twin engine: combines multiple member profiles (self, spouse,
parents, kids, siblings) into shared household finances, family floater health
insurance adequacy, and structured family medical history risk context.

All calculations reuse formulas.py and insurance_twin.py constants; nothing here
mutates individual member profiles or constitutes clinical/financial advice.
"""

from __future__ import annotations

from typing import Any

from formulas import (
    coverage_adequacy_ratio,
    dti_ratio,
    emergency_fund_months,
    financial_stability_score,
    insurance_adequacy_score,
    premium_affordability_ratio,
    savings_rate,
)
from insurance_twin import CONDITION_COST_TABLE, RECOMMENDED_RIDERS, SERIOUS_CONDITIONS

BLOOD_RELATIONS = {"parent", "child", "sibling"}
VALID_RELATIONS = ("self", "spouse", "parent", "child", "sibling", "other")
RELATION_LABELS = {
    "self": "Self",
    "spouse": "Spouse / Partner",
    "parent": "Parent",
    "child": "Child",
    "sibling": "Sibling",
    "other": "Other Dependent",
}

CONDITION_LABELS = {
    "heart_attack": "Heart attack",
    "stroke": "Stroke",
    "heart_disease": "Heart disease",
    "cancer": "Cancer",
    "kidney_disease": "Kidney disease",
    "diabetes": "Diabetes",
    "hypertension": "Hypertension",
}

FAMILY_RISK_GUIDANCE: dict[str, str] = {
    "heart_attack": "First-degree history of heart attack increases early CVD risk; consider baseline lipid profile, BP tracking, ApoB/hs-CRP discussion, and avoiding tobacco.",
    "heart_disease": "First-degree history of heart disease warrants proactive BP, LDL cholesterol, and lifestyle monitoring earlier than average.",
    "stroke": "Family history of stroke elevates vascular risk; keep BP strictly below 130/80 mmHg and monitor cholesterol and glucose.",
    "diabetes": "Family history of type 2 diabetes raises lifetime risk; screen fasting glucose and HbA1c annually even if currently normal.",
    "hypertension": "Family history of hypertension increases BP sensitivity; limit salt (< 5 g/day) and check home BP periodically.",
    "cancer": "Family history of cancer should be shared with a physician to tailor age-appropriate preventive screening.",
    "kidney_disease": "Family history of kidney disease warrants periodic creatinine/eGFR and urine albumin checks plus strict BP/sugar control.",
}


def _age_base_cost(age: int | None) -> float:
    if age is None:
        return 75_000.0
    if age < 18:
        return 25_000.0
    if age <= 35:
        return 50_000.0
    if age <= 50:
        return 120_000.0
    if age <= 60:
        return 220_000.0
    return 400_000.0


def _estimate_inline_member_cost(age: int | None, conditions: list[str]) -> float:
    base = _age_base_cost(age)
    extra = sum(CONDITION_COST_TABLE.get(c, 150_000.0) for c in conditions)
    return base + extra


def _inline_recommended_riders(age: int | None, conditions: list[str]) -> set[str]:
    riders = {"Personal Accident Rider"}
    cond_set = set(conditions)
    if cond_set & SERIOUS_CONDITIONS or (age is not None and age >= 50):
        riders.add("Critical Illness Rider")
    if "diabetes" in cond_set:
        riders.add("Diabetes Care Rider")
    if "hypertension" in cond_set or (age is not None and age >= 45):
        riders.add("Hospital Cash Rider")
    return riders


def compute_family_history(members: list[dict[str, Any]]) -> dict[str, Any]:
    """Build structured genetic family medical history vs non-genetic household care history."""
    genetic_map: dict[str, list[str]] = {}
    care_map: dict[str, list[str]] = {}
    risk_signals: list[dict[str, Any]] = []

    for m in members:
        relation = m["relation"]
        if relation == "self":
            continue
        label = f"{m['display_name']} ({RELATION_LABELS.get(relation, relation)})"
        conditions = list(dict.fromkeys(m.get("conditions") or []))
        target = genetic_map if relation in BLOOD_RELATIONS else care_map
        for cond in conditions:
            if cond in CONDITION_LABELS:
                target.setdefault(cond, []).append(label)
        if relation in BLOOD_RELATIONS:
            for sig in m.get("risk_signals") or []:
                risk_signals.append({"member": label, "signal": sig})

    genetic = [
        {
            "condition": cond,
            "label": CONDITION_LABELS[cond],
            "members": names,
            "risk_note": FAMILY_RISK_GUIDANCE.get(cond, "Discuss targeted screening with a clinician."),
        }
        for cond, names in sorted(genetic_map.items())
    ]
    household_care = [
        {
            "condition": cond,
            "label": CONDITION_LABELS[cond],
            "members": names,
        }
        for cond, names in sorted(care_map.items())
    ]

    return {
        "genetic_conditions": genetic,
        "household_care_conditions": household_care,
        "observed_risk_signals": risk_signals,
        "flags": {
            "heart_history": bool({"heart_attack", "heart_disease"} & set(genetic_map)),
            "stroke_history": "stroke" in genetic_map,
            "diabetes_history": "diabetes" in genetic_map,
            "hypertension_history": "hypertension" in genetic_map,
            "cancer_history": "cancer" in genetic_map,
            "kidney_history": "kidney_disease" in genetic_map,
        },
        "risk_summary": (
            "Blood-relative history recorded for "
            + ", ".join(g["label"].lower() for g in genetic)
            + "."
            if genetic
            else (
                "No diagnosed blood-relative conditions recorded, but elevated measured risk signals exist."
                if risk_signals
                else "No blood-relative medical history recorded."
            )
        ),
    }


def analyze_household(
    household: dict[str, Any],
    resolved_members: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compute combined household finances, shared floater insurance adequacy, and family history.

    Each item in ``resolved_members`` has:
      - id, relation, display_name, linked_user_id, is_linked
      - age, conditions
      - income, fixed_expenses, variable_expenses, emis, savings_balance, investments_total
      - estimated_medical_cost, individual_sum_insured, life_cover, health_score, stability_score, recommended_riders
    """
    total_income = sum(float(m.get("income") or 0) for m in resolved_members)
    total_fixed = sum(float(m.get("fixed_expenses") or 0) for m in resolved_members)
    total_variable = sum(float(m.get("variable_expenses") or 0) for m in resolved_members)
    total_emis = sum(float(m.get("emis") or 0) for m in resolved_members)
    total_savings = sum(float(m.get("savings_balance") or 0) for m in resolved_members)
    total_investments = sum(float(m.get("investments_total") or 0) for m in resolved_members)
    total_expenses = total_fixed + total_variable
    disposable = total_income - total_expenses - total_emis

    if total_income > 0:
        hh_dti = dti_ratio(total_fixed, total_emis, total_income)
        hh_sav_rate = savings_rate(total_income, total_fixed, total_variable)
    else:
        hh_dti = 0.0
        hh_sav_rate = 0.0

    hh_ef = emergency_fund_months(total_savings, total_fixed, total_variable)
    hh_stability = financial_stability_score(hh_dti, hh_sav_rate, hh_ef) if total_income > 0 else 0

    # --- Shared family floater insurance ---
    floater_cover = float(household.get("floater_sum_insured") or 0)
    floater_premium = float(household.get("floater_annual_premium") or 0)
    floater_riders = list(household.get("floater_riders") or [])
    floater_existing_lower = {r.lower().strip() for r in floater_riders}

    total_medical_cost = sum(float(m.get("estimated_medical_cost") or 0) for m in resolved_members)
    individual_cover_sum = sum(float(m.get("individual_sum_insured") or 0) for m in resolved_members)
    effective_cover = floater_cover if floater_cover > 0 else individual_cover_sum

    recommended_riders: set[str] = set()
    for m in resolved_members:
        recommended_riders |= set(m.get("recommended_riders") or [])
    rec_list = sorted(recommended_riders)
    rider_gaps = [r for r in rec_list if r.lower().strip() not in floater_existing_lower]

    cov_ratio = coverage_adequacy_ratio(effective_cover, total_medical_cost) if total_medical_cost > 0 else None
    annual_income = total_income * 12
    prem_ratio = premium_affordability_ratio(floater_premium, annual_income) if annual_income > 0 else 0.0
    ins_score = (
        insurance_adequacy_score(cov_ratio if cov_ratio is not None else 1.5, prem_ratio, len(rider_gaps))
        if resolved_members
        else 0
    )

    total_life_cover = sum(float(m.get("life_cover") or 0) for m in resolved_members)
    recommended_life_cover = 10 * annual_income
    life_cover_gap = max(0.0, recommended_life_cover - total_life_cover)

    # --- Household alerts / insights ---
    insights: list[dict[str, str]] = []
    seniors = [m["display_name"] for m in resolved_members if (m.get("age") or 0) >= 60]
    if seniors and floater_cover > 0:
        insights.append({
            "severity": "warning",
            "title": "Separate senior policy recommended",
            "detail": (
                f"{', '.join(seniors)} (age 60+) can raise a shared family floater premium sharply and allow a single "
                "hospitalisation to exhaust cover for younger members. Consider a separate senior citizen policy plus super top-up."
            ),
        })
    if cov_ratio is not None and cov_ratio < 1.0:
        shortfall = max(0.0, total_medical_cost - effective_cover)
        insights.append({
            "severity": "warning",
            "title": "Family health cover shortfall",
            "detail": (
                f"Effective cover (₹{effective_cover:,.0f}) covers only {cov_ratio * 100:.0f}% of projected combined 5-year "
                f"medical costs (₹{total_medical_cost:,.0f}). Shortfall: ₹{shortfall:,.0f} — consider a super top-up."
            ),
        })
    if total_income > 0 and hh_dti > 0.36:
        insights.append({
            "severity": "warning" if hh_dti > 0.43 else "info",
            "title": "Household debt load is elevated",
            "detail": f"Combined DTI is {hh_dti * 100:.0f}% (comfort target ≤ 36%). Avoid new shared EMIs until debt eases.",
        })
    if total_expenses > 0 and hh_ef < 6:
        need = max(0.0, 6 * total_expenses - total_savings)
        insights.append({
            "severity": "warning" if hh_ef < 3 else "info",
            "title": "Build a 6-month household emergency fund",
            "detail": f"Combined savings cover {hh_ef:.1f} months of household expenses; ₹{need:,.0f} more reaches 6 months.",
        })

    family_history = compute_family_history(resolved_members)
    if family_history["genetic_conditions"]:
        names = ", ".join(g["label"] for g in family_history["genetic_conditions"])
        insights.append({
            "severity": "info",
            "title": "Family medical history feeds your AI Advisor",
            "detail": f"Recorded blood-relative conditions ({names}) are automatically included as risk context in your advisor chats.",
        })

    return {
        "member_count": len(resolved_members),
        "finance": {
            "monthly_income": round(total_income, 2),
            "fixed_expenses": round(total_fixed, 2),
            "variable_expenses": round(total_variable, 2),
            "monthly_expenses": round(total_expenses, 2),
            "monthly_emis": round(total_emis, 2),
            "disposable_income": round(disposable, 2),
            "savings_balance": round(total_savings, 2),
            "investments_total": round(total_investments, 2),
            "net_worth": round(total_savings + total_investments, 2),
            "dti_ratio": hh_dti,
            "savings_rate": hh_sav_rate,
            "emergency_fund_months": hh_ef,
            "financial_stability_score": hh_stability,
        },
        "insurance": {
            "floater_sum_insured": round(floater_cover, 2),
            "floater_annual_premium": round(floater_premium, 2),
            "floater_riders": floater_riders,
            "individual_cover_sum": round(individual_cover_sum, 2),
            "effective_cover": round(effective_cover, 2),
            "using_floater": floater_cover > 0,
            "estimated_future_cost": round(total_medical_cost, 2),
            "coverage_adequacy_ratio": cov_ratio,
            "premium_affordability_ratio": prem_ratio,
            "recommended_riders": rec_list,
            "rider_gaps": rider_gaps,
            "insurance_adequacy_score": ins_score,
            "life_cover_total": round(total_life_cover, 2),
            "life_cover_recommended": round(recommended_life_cover, 2),
            "life_cover_gap": round(life_cover_gap, 2),
        },
        "family_history": family_history,
        "insights": insights,
        "members": resolved_members,
        "disclaimer": (
            "Household projections combine individual estimates for illustrative planning only. "
            "Family history flags risk context and does not diagnose disease or alter your personal ML scores."
        ),
    }


def inline_member_metrics(member: dict[str, Any]) -> dict[str, Any]:
    """Derive cost & rider signals for a member entered inline (without a full linked twin)."""
    age = member.get("age")
    conditions = list(member.get("conditions") or [])
    return {
        "estimated_medical_cost": _estimate_inline_member_cost(age, conditions),
        "recommended_riders": sorted(_inline_recommended_riders(age, conditions)),
    }


def linked_member_riders(health_profile: dict[str, Any]) -> list[str]:
    return [r["rider"] for r in RECOMMENDED_RIDERS if r["trigger"](health_profile)]


def linked_member_risk_signals(health_inputs: dict[str, Any], health_profile: dict[str, Any]) -> list[str]:
    """Elevated measured risk signals from a linked twin that aren't already listed as diagnosed conditions."""
    conds = set(health_inputs.get("conditions") or [])
    signals: list[str] = []
    bp_stage = health_profile.get("hypertension_stage")
    if bp_stage in ("Stage 1", "Stage 2") and "hypertension" not in conds:
        signals.append(f"Blood pressure {bp_stage} ({health_inputs.get('ap_hi')}/{health_inputs.get('ap_lo')} mmHg)")
    diab_ind = health_profile.get("diabetes_indicator")
    if diab_ind in ("Medium", "High") and "diabetes" not in conds:
        glucose = health_inputs.get("blood_glucose_level")
        range_label = "diabetes range" if diab_ind == "High" else "pre-diabetes range"
        signals.append(f"Fasting glucose {glucose} mg/dL ({range_label})")
    cardio = health_profile.get("cardio_risk") or {}
    if cardio.get("label") in ("Elevated", "High", "Very High") and not (conds & {"heart_attack", "heart_disease", "stroke"}):
        signals.append(f"Cardiovascular model: {cardio['label']} ({round(cardio.get('probability', 0) * 100, 1)}%)")
    chol = health_inputs.get("cholesterol")
    if chol in (2, 3):
        signals.append("Cholesterol well above normal" if chol == 3 else "Cholesterol above normal")
    return signals
