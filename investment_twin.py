"""
investment_twin.py -- Investment Twin: portfolio allocation, risk, SIP projections,
tax-saving use and retirement readiness (deterministic, rule/formula based).

Return and volatility figures are long-run Indian market assumptions for illustration,
not forecasts. Nothing here is licensed investment advice.
"""

from __future__ import annotations

import math

import numpy as np

# Long-run nominal annual return / volatility assumptions per instrument.
ASSETS: dict[str, dict] = {
    "equity_mf": {"label": "Equity mutual fund", "bucket": "equity", "ret": 0.12, "vol": 0.18, "lock_years": 0,
                  "tax": "LTCG 12.5% on gains above ₹1.25 lakh/yr after 1 year; STCG 20%."},
    "index_fund": {"label": "Index fund / ETF", "bucket": "equity", "ret": 0.115, "vol": 0.16, "lock_years": 0,
                   "tax": "Same as equity funds; lowest cost way to own the market."},
    "elss": {"label": "ELSS (tax saver)", "bucket": "equity", "ret": 0.12, "vol": 0.19, "lock_years": 3,
             "tax": "80C deduction (old regime); 3-year lock-in per instalment."},
    "direct_equity": {"label": "Direct stocks", "bucket": "equity", "ret": 0.13, "vol": 0.25, "lock_years": 0,
                      "tax": "LTCG 12.5% after 1 year; STCG 20%."},
    "debt_mf": {"label": "Debt fund", "bucket": "debt", "ret": 0.07, "vol": 0.03, "lock_years": 0,
                "tax": "Gains taxed at your slab rate."},
    "fd": {"label": "Fixed deposit", "bucket": "debt", "ret": 0.068, "vol": 0.0, "lock_years": 0,
           "tax": "Interest taxed at slab rate; TDS above ₹40,000/yr."},
    "ppf": {"label": "PPF", "bucket": "debt", "ret": 0.071, "vol": 0.0, "lock_years": 15,
            "tax": "Exempt-exempt-exempt; 80C up to ₹1.5 lakh (old regime)."},
    "epf": {"label": "EPF / VPF", "bucket": "debt", "ret": 0.0825, "vol": 0.0, "lock_years": 0,
            "tax": "Tax-free up to ₹2.5 lakh/yr contribution; employee share counts for 80C."},
    "nps": {"label": "NPS", "bucket": "equity", "ret": 0.10, "vol": 0.12, "lock_years": 0,
            "tax": "Extra ₹50,000 deduction under 80CCD(1B); locked until 60."},
    "gold": {"label": "Gold / SGB / Gold ETF", "bucket": "gold", "ret": 0.09, "vol": 0.14, "lock_years": 0,
             "tax": "SGB held to maturity is tax-free; ETFs taxed like other assets."},
    "real_estate": {"label": "Real estate / REIT", "bucket": "alternative", "ret": 0.08, "vol": 0.12, "lock_years": 0,
                    "tax": "LTCG 12.5% after 2 years; illiquid."},
    "crypto": {"label": "Crypto", "bucket": "alternative", "ret": 0.15, "vol": 0.70, "lock_years": 0,
               "tax": "Flat 30% on gains, 1% TDS; losses cannot be set off."},
    "cash": {"label": "Savings / liquid fund", "bucket": "cash", "ret": 0.035, "vol": 0.005, "lock_years": 0,
             "tax": "Interest taxed at slab rate."},
}
BUCKETS = ("equity", "debt", "gold", "alternative", "cash")
BUCKET_LABELS = {"equity": "Equity", "debt": "Debt", "gold": "Gold", "alternative": "Alternatives", "cash": "Cash"}
BUCKET_RETURN = {"equity": 0.12, "debt": 0.07, "gold": 0.09, "alternative": 0.09, "cash": 0.035}
BUCKET_VOL = {"equity": 0.18, "debt": 0.03, "gold": 0.14, "alternative": 0.25, "cash": 0.005}
INFLATION = 0.06
SAFE_WITHDRAWAL_MULTIPLE = 25
SECTION_80C_LIMIT = 150_000
NPS_80CCD1B_LIMIT = 50_000


def derive_risk_profile(age: int, stability: float, emergency_months: float) -> str:
    if age >= 50 or stability < 40 or emergency_months < 3:
        return "conservative"
    if age < 35 and stability >= 70:
        return "aggressive"
    return "moderate"


def target_allocation(age: int, risk_profile: str, stability: float, emergency_months: float) -> dict[str, float]:
    """Percent per bucket: equity ~ 100 - age, tilted by risk profile, capped while foundations are weak."""
    equity = min(80.0, max(20.0, 100.0 - age))
    equity += {"conservative": -15.0, "moderate": 0.0, "aggressive": 10.0}.get(risk_profile, 0.0)
    equity = min(85.0, max(10.0, equity))
    if stability < 40 or emergency_months < 3:
        equity = min(equity, 30.0)
    gold = 10.0
    alternative = 5.0 if risk_profile == "aggressive" else 0.0
    debt = 100.0 - equity - gold - alternative
    return {"equity": equity, "debt": debt, "gold": gold, "alternative": alternative, "cash": 0.0}


def fv_lump(amount: float, annual_return: float, years: float) -> float:
    return amount * (1 + annual_return) ** years


def fv_sip(monthly: float, annual_return: float, years: float, step_up: float = 0.0) -> float:
    """Future value of a monthly SIP (invested at month start) that rises by ``step_up`` every 12 months."""
    rm = (1 + annual_return) ** (1 / 12) - 1
    balance, sip = 0.0, monthly
    for month in range(int(round(years * 12))):
        if month and month % 12 == 0:
            sip *= 1 + step_up
        balance = (balance + sip) * (1 + rm)
    return balance


def required_sip(target: float, years: float, annual_return: float, step_up: float = 0.0, current: float = 0.0) -> float:
    remaining = target - fv_lump(current, annual_return, years)
    if remaining <= 0:
        return 0.0
    unit = fv_sip(1.0, annual_return, years, step_up)
    return remaining / unit if unit > 0 else remaining


def _portfolio_vol(weights: dict[str, float]) -> float:
    # Correlation 1 within a bucket, 0.2 across buckets (simple illustrative structure).
    keys = [k for k, w in weights.items() if w > 0]
    total = 0.0
    for a in keys:
        for b in keys:
            rho = 1.0 if a == b else 0.2
            total += weights[a] * weights[b] * BUCKET_VOL[a] * BUCKET_VOL[b] * rho
    return math.sqrt(total)


def project_portfolio(
    current: float, monthly_sip: float, annual_return: float, volatility: float, years: int,
    step_up: float = 0.0, iterations: int = 1500, seed: int | None = 7,
) -> list[dict]:
    """Monte Carlo (lognormal monthly returns) yearly p10/median/p90 plus the amount invested."""
    years = max(1, min(int(years), 40))
    rng = np.random.default_rng(seed)
    mu = math.log(1 + annual_return) / 12
    sigma = volatility / math.sqrt(12)
    balances = np.full(iterations, float(current))
    invested, sip = float(current), float(monthly_sip)
    points = [{"year": 0, "p10": round(current), "median": round(current), "p90": round(current), "invested": round(current),
               "expected": round(current)}]
    expected = float(current)
    rm = (1 + annual_return) ** (1 / 12) - 1
    for month in range(1, years * 12 + 1):
        if month > 1 and (month - 1) % 12 == 0:
            sip *= 1 + step_up
        growth = np.exp(rng.normal(mu - 0.5 * sigma ** 2, sigma, iterations))
        balances = (balances + sip) * growth
        expected = (expected + sip) * (1 + rm)
        invested += sip
        if month % 12 == 0:
            p10, median, p90 = np.quantile(balances, [0.1, 0.5, 0.9])
            points.append({"year": month // 12, "p10": round(float(p10)), "median": round(float(median)),
                           "p90": round(float(p90)), "invested": round(invested), "expected": round(expected)})
    return points


def _income_tax_rate(annual_income: float) -> float:
    # Old-regime marginal rate incl. 4% cess, used only to size the 80C saving.
    if annual_income > 1_000_000:
        return 0.312
    if annual_income > 500_000:
        return 0.208
    return 0.052


def analyze_portfolio(investment_inputs: dict, age: int, finance_inputs: dict, finance_profile: dict) -> dict:
    holdings = [h for h in investment_inputs.get("holdings", []) if h.get("type") in ASSETS]
    income = float(finance_inputs.get("income") or finance_profile.get("monthly_income") or 0)
    stability = float(finance_profile.get("financial_stability_score") or 0)
    emergency = float(finance_profile.get("emergency_fund_months") or 0)
    disposable = float(finance_profile.get("disposable_income") or 0)
    risk_profile = investment_inputs.get("risk_profile") or derive_risk_profile(age, stability, emergency)
    retirement_age = int(investment_inputs.get("retirement_age") or 60)

    total = sum(float(h.get("value", 0)) for h in holdings)
    total_sip = sum(float(h.get("monthly_sip", 0)) for h in holdings)
    by_bucket = {b: 0.0 for b in BUCKETS}
    sip_by_bucket = {b: 0.0 for b in BUCKETS}
    by_type: dict[str, float] = {}
    for h in holdings:
        asset = ASSETS[h["type"]]
        by_bucket[asset["bucket"]] += float(h.get("value", 0))
        sip_by_bucket[asset["bucket"]] += float(h.get("monthly_sip", 0))
        by_type[h["type"]] = by_type.get(h["type"], 0.0) + float(h.get("value", 0))

    target = target_allocation(age, risk_profile, stability, emergency)
    actual = {b: (by_bucket[b] / total * 100 if total else 0.0) for b in BUCKETS}
    drift = {b: round(actual[b] - target[b], 1) for b in BUCKETS}

    if total:
        weights = {b: by_bucket[b] / total for b in BUCKETS}
        expected_return = sum(float(h.get("value", 0)) / total * ASSETS[h["type"]]["ret"] for h in holdings)
    else:
        weights = {b: target[b] / 100 for b in BUCKETS}
        expected_return = sum(weights[b] * BUCKET_RETURN[b] for b in BUCKETS)
    volatility = _portfolio_vol(weights)
    target_weights = {b: target[b] / 100 for b in BUCKETS}
    target_return = sum(target_weights[b] * BUCKET_RETURN[b] for b in BUCKETS)

    shares = [float(h.get("value", 0)) / total for h in holdings] if total else []
    hhi = sum(s * s for s in shares)
    n = len(shares)
    diversification = 0.0 if n == 0 else 25.0 if n == 1 else min(100.0, (1 - hhi) / (1 - 1 / min(n, 6)) * 100)
    largest = max(holdings, key=lambda h: float(h.get("value", 0)), default=None)
    largest_share = (float(largest["value"]) / total * 100) if largest and total else 0.0
    crypto_share = by_type.get("crypto", 0.0) / total * 100 if total else 0.0

    sip_rate = total_sip / income if income else 0.0
    risk_penalty = (40 if crypto_share > 10 else 0) + (30 if largest_share > 40 and n > 1 else 0) \
        + (20 if drift["equity"] > 20 else 0)
    components = [
        {"key": "allocation", "label": "Allocation fit", "weight": 25,
         "score": max(0.0, 100 - sum(abs(v) for v in drift.values())) if total else 0.0},
        {"key": "diversification", "label": "Diversification", "weight": 15, "score": diversification},
        {"key": "sip", "label": "Investing discipline (SIP vs 20% of income)", "weight": 25,
         "score": min(100.0, sip_rate / 0.20 * 100)},
        {"key": "safety_net", "label": "Emergency fund first", "weight": 20, "score": min(100.0, emergency / 6 * 100)},
        {"key": "risk_control", "label": "Risk control", "weight": 15, "score": max(0.0, 100.0 - risk_penalty)},
    ]
    for c in components:
        c["score"] = round(c["score"], 1)
        c["points"] = round(c["score"] * c["weight"] / 100, 1)
    score = int(round(sum(c["points"] for c in components)))

    annual_income = income * 12
    contrib_80c = sum(float(h.get("monthly_sip", 0)) * 12 for h in holdings if h["type"] in ("elss", "ppf", "epf"))
    used_80c = min(SECTION_80C_LIMIT, contrib_80c)
    used_nps = min(NPS_80CCD1B_LIMIT, sum(float(h.get("monthly_sip", 0)) * 12 for h in holdings if h["type"] == "nps"))
    rate = _income_tax_rate(annual_income)
    tax = {
        "section_80c": {"limit": SECTION_80C_LIMIT, "used": round(used_80c), "unused": round(SECTION_80C_LIMIT - used_80c)},
        "section_80ccd_1b": {"limit": NPS_80CCD1B_LIMIT, "used": round(used_nps), "unused": round(NPS_80CCD1B_LIMIT - used_nps)},
        "marginal_rate": rate,
        "potential_extra_saving": round((SECTION_80C_LIMIT - used_80c + NPS_80CCD1B_LIMIT - used_nps) * rate),
        "note": "Deductions apply only under the old tax regime; the new regime's lower slabs may still be better.",
    }

    years_to_retire = max(0, retirement_age - age)
    monthly_expenses = float(finance_profile.get("monthly_expenses") or 0)
    annual_need_at_retirement = monthly_expenses * 12 * (1 + INFLATION) ** years_to_retire
    corpus_needed = annual_need_at_retirement * SAFE_WITHDRAWAL_MULTIPLE
    step_up = 0.05
    projected_corpus = fv_lump(total, expected_return, years_to_retire) + fv_sip(total_sip, expected_return, years_to_retire, step_up)
    gap = max(0.0, corpus_needed - projected_corpus)
    extra_sip = required_sip(gap, years_to_retire, target_return, step_up) if years_to_retire and gap else 0.0
    retirement = {
        "retirement_age": retirement_age,
        "years_to_retire": years_to_retire,
        "annual_expenses_at_retirement": round(annual_need_at_retirement),
        "corpus_needed": round(corpus_needed),
        "projected_corpus": round(projected_corpus),
        "gap": round(gap),
        "readiness_percent": round(min(100.0, projected_corpus / corpus_needed * 100), 1) if corpus_needed else 100.0,
        "extra_monthly_sip_needed": round(extra_sip),
        "assumptions": f"Expenses grow {INFLATION:.0%}/yr; corpus = {SAFE_WITHDRAWAL_MULTIPLE}x first-year retirement "
                       f"expenses; SIPs step up {step_up:.0%}/yr; returns at the current mix ({expected_return:.1%}).",
    }

    rebalance = []
    for b in BUCKETS:
        amount = drift[b] / 100 * total
        if total and abs(amount) >= max(5000, total * 0.03):
            rebalance.append({"bucket": b, "label": BUCKET_LABELS[b], "action": "reduce" if amount > 0 else "add",
                              "amount": round(abs(amount)), "drift": drift[b]})
    rebalance.sort(key=lambda r: -r["amount"])

    insights: list[dict] = []
    if emergency < 6:
        need = max(0.0, 6 * monthly_expenses - float(finance_profile.get("savings_balance") or 0)
                   - float(finance_profile.get("liquid_investments") or 0))
        insights.append({"severity": "warning" if emergency < 3 else "info", "title": "Finish the emergency fund first",
                         "detail": f"You hold {emergency:.1f} months of expenses; about ₹{need:,.0f} more in a liquid fund "
                                   "reaches 6 months before taking more market risk."})
    if total == 0:
        insights.append({"severity": "info", "title": "No investments recorded",
                         "detail": "Add your mutual funds, PPF, EPF, FDs or gold so the twin can track allocation and growth."})
    if sip_rate < 0.2 and income:
        gap_sip = max(0.0, 0.2 * income - total_sip)
        affordable = max(0.0, min(gap_sip, disposable * 0.6))
        insights.append({"severity": "info", "title": "Invest closer to 20% of income",
                         "detail": f"SIPs are {sip_rate:.0%} of income; reaching 20% needs ₹{gap_sip:,.0f}/month more. "
                                   + (f"About ₹{affordable:,.0f} of that fits within 60% of your free cash (₹{disposable:,.0f})."
                                      if affordable >= 500 else "Free cash is already tight, so trim spending before adding SIPs.")})
    if crypto_share > 10:
        insights.append({"severity": "warning", "title": "High crypto exposure",
                         "detail": f"Crypto is {crypto_share:.0f}% of the portfolio; most planners cap speculative assets at 5-10%."})
    if largest and largest_share > 40 and n > 1:
        insights.append({"severity": "warning", "title": "Concentrated in one holding",
                         "detail": f"{largest.get('name') or ASSETS[largest['type']]['label']} is {largest_share:.0f}% of the portfolio."})
    if rebalance:
        top = rebalance[0]
        insights.append({"severity": "info", "title": f"{top['label']} is {abs(top['drift']):.0f} pts off target",
                         "detail": f"{'Trim' if top['action'] == 'reduce' else 'Add'} about ₹{top['amount']:,.0f} "
                                   f"({'redirect new SIPs' if top['action'] == 'add' else 'or pause SIPs into it'}) to rebalance."})
    if tax["section_80c"]["unused"] > 0 and annual_income > 700_000:
        insights.append({"severity": "info", "title": "Unused 80C room",
                         "detail": f"₹{tax['section_80c']['unused']:,.0f} of 80C is unused; under the old regime that could "
                                   f"save about ₹{tax['section_80c']['unused'] * rate:,.0f} in tax (ELSS, PPF, VPF)."})
    if retirement["gap"] > 0 and years_to_retire:
        insights.append({"severity": "warning" if retirement["readiness_percent"] < 50 else "info",
                         "title": f"Retirement {retirement['readiness_percent']:.0f}% funded",
                         "detail": f"About ₹{extra_sip:,.0f}/month more (stepping up 5%/yr) closes the "
                                   f"₹{gap:,.0f} gap by age {retirement_age}."})

    return {
        "total_value": round(total),
        "monthly_sip": round(total_sip),
        "holding_count": n,
        "plan": monthly_plan(income, disposable, total_sip, monthly_expenses, finance_profile, target, tax, annual_income),
        "risk_profile": risk_profile,
        "risk_profile_derived": not investment_inputs.get("risk_profile"),
        "allocation": [{"bucket": b, "label": BUCKET_LABELS[b], "value": round(by_bucket[b]), "percent": round(actual[b], 1),
                        "target_percent": round(target[b], 1), "drift": drift[b], "monthly_sip": round(sip_by_bucket[b])}
                       for b in BUCKETS],
        "by_type": [{"type": t, "label": ASSETS[t]["label"], "value": round(v), "percent": round(v / total * 100, 1) if total else 0}
                    for t, v in sorted(by_type.items(), key=lambda kv: -kv[1])],
        "expected_return": round(expected_return, 4),
        "target_return": round(target_return, 4),
        "volatility": round(volatility, 4),
        "diversification": round(diversification, 1),
        "largest_holding_percent": round(largest_share, 1),
        "sip_rate": round(sip_rate, 4),
        "investment_score": score,
        "score_components": components,
        "tax": tax,
        "retirement": retirement,
        "rebalance": rebalance,
        "insights": insights,
        "net_worth": round(total + float(finance_profile.get("savings_balance") or 0)),
        "disclaimer": "Illustrative projections from long-run averages; not SEBI-registered investment advice.",
    }


def asset_catalog() -> list[dict]:
    return [{"type": k, **{f: v[f] for f in ("label", "bucket", "ret", "vol", "lock_years", "tax")}} for k, v in ASSETS.items()]


PLAN_INSTRUMENTS = {
    "equity": ("Nifty 50 / Next 50 index fund", "Low-cost core equity for long-term growth."),
    "debt": ("PPF or short-duration debt fund", "Stability and predictable returns."),
    "gold": ("Gold ETF / Sovereign Gold Bond", "Hedge against inflation and equity crashes."),
    "alternative": ("REIT", "Small real-estate exposure with liquidity."),
}


def _round500(value: float) -> int:
    return int(round(value / 500.0)) * 500


def monthly_plan(income: float, disposable: float, current_sip: float, monthly_expenses: float,
                 finance_profile: dict, target: dict[str, float], tax: dict, annual_income: float) -> dict:
    """Where each rupee of a sensible monthly investing budget should go, in planning order."""
    budget = max(current_sip, min(0.2 * income, max(0.0, disposable) * 0.6 + current_sip))
    if budget < 500:
        return {"monthly_budget": 0, "current_sip": round(current_sip), "extra_needed": 0, "items": [],
                "note": "Free cash is negative or very small. Cut spending or EMIs first; then start with a ₹500 liquid-fund SIP."}
    remaining = float(budget)
    items: list[dict] = []

    def add(instrument: str, bucket: str, amount: float, reason: str) -> None:
        nonlocal remaining
        amount = _round500(min(remaining, amount))
        if amount >= 500:
            items.append({"instrument": instrument, "bucket": bucket, "monthly": amount, "reason": reason})
            remaining -= amount

    buffer_gap = max(0.0, 6 * monthly_expenses - float(finance_profile.get("savings_balance") or 0)
                     - float(finance_profile.get("liquid_investments") or 0))
    if buffer_gap > 0:
        months = max(6, min(18, round(buffer_gap / max(1.0, budget * 0.5))))
        add("Liquid fund / recurring deposit", "cash", buffer_gap / months,
            f"Builds the ₹{buffer_gap:,.0f} emergency-fund gap in about {months} months; keep it out of the market.")
    if annual_income > 700_000 and tax["section_80c"]["unused"] > 0:
        equity_heavy = target["equity"] >= 40
        add("ELSS tax-saver fund" if equity_heavy else "PPF", "equity" if equity_heavy else "debt",
            min(tax["section_80c"]["unused"] / 12, remaining * 0.5),
            f"Uses ₹{tax['section_80c']['unused']:,.0f}/yr of unused 80C room (old regime) while investing.")
    if annual_income > 1_500_000 and tax["section_80ccd_1b"]["unused"] > 0:
        add("NPS Tier I", "equity", min(tax["section_80ccd_1b"]["unused"] / 12, remaining * 0.3),
            "Extra ₹50,000 deduction under 80CCD(1B), locked for retirement.")
    pool = remaining
    amounts = {b: pool * s / 100 for b, s in target.items() if b in PLAN_INSTRUMENTS and s > 0}
    if amounts:
        top = max(amounts, key=amounts.get)
        # Fold slivers under ₹1,000 into the main bucket rather than suggesting token SIPs.
        for bucket in [b for b, v in amounts.items() if v < 1000 and b != top]:
            amounts[top] += amounts.pop(bucket)
        order = sorted(amounts, key=lambda b: -amounts[b])
        for i, bucket in enumerate(order):
            instrument, reason = PLAN_INSTRUMENTS[bucket]
            share = amounts[bucket] / pool * 100
            add(instrument, bucket, remaining if i == len(order) - 1 else amounts[bucket],
                f"{reason} (~{share:.0f}% of what's left after the steps above).")
    return {
        "monthly_budget": _round500(budget),
        "current_sip": round(current_sip),
        "extra_needed": max(0, _round500(budget - current_sip)),
        "items": items,
        "note": "Budget = 20% of income, capped at your current SIPs plus 60% of free cash. Prefer direct plans and "
                "automate SIPs on salary day.",
    }


# Share of each holding that can be drawn within days without penalty (counts toward the emergency fund).
LIQUIDITY = {"cash": 1.0, "fd": 1.0, "debt_mf": 0.9}


def investment_summary(investment_inputs: dict) -> dict:
    holdings = [h for h in investment_inputs.get("holdings", []) if h.get("type") in ASSETS]
    return {
        "total": sum(float(h.get("value", 0)) for h in holdings),
        "liquid": sum(float(h.get("value", 0)) * LIQUIDITY.get(h["type"], 0.0) for h in holdings),
        "monthly_sip": sum(float(h.get("monthly_sip", 0)) for h in holdings),
    }
