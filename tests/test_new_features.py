from datetime import date, timedelta

from fastapi.testclient import TestClient

from cascade_engine import PRESETS
from digest import build_digest, habit_event, streaks
from goal_planner import plan_goal
from investment_twin import analyze_portfolio, fv_sip, project_portfolio, required_sip, target_allocation
from test_backend_api import make_test_app, valid_onboarding_payload

USER = "synthetic-user-001"
FINANCE = {"income": 100_000, "fixed_expenses": 25_000, "variable_expenses": 35_000, "emis": 10_000, "savings_balance": 300_000}
FINANCE_PROFILE = {"financial_stability_score": 72, "emergency_fund_months": 5.0, "disposable_income": 30_000,
                   "monthly_income": 100_000, "monthly_expenses": 60_000, "savings_balance": 300_000}


def onboarded_client():
    app, _ = make_test_app()
    client = TestClient(app)
    client.post("/onboard", json=valid_onboarding_payload())
    client.post("/assess", json={"user_id": USER})
    return app, client


# --- pure maths -------------------------------------------------------------

def test_sip_maths_round_trip():
    assert fv_sip(10_000, 0.0, 1) == 120_000
    sip = required_sip(1_000_000, 5, 0.10)
    assert abs(fv_sip(sip, 0.10, 5) - 1_000_000) < 1
    assert required_sip(100, 5, 0.1, current=1_000) == 0


def test_target_allocation_caps_equity_when_foundations_are_weak():
    strong = target_allocation(30, "aggressive", 80, 8)
    weak = target_allocation(30, "aggressive", 30, 1)
    assert strong["equity"] > 70 and weak["equity"] <= 30
    assert abs(sum(strong.values()) - 100) < 1e-9


def test_portfolio_analysis_flags_crypto_and_drift():
    holdings = [{"type": "crypto", "name": "BTC", "value": 400_000, "monthly_sip": 0},
                {"type": "fd", "name": "Bank FD", "value": 600_000, "monthly_sip": 5_000}]
    a = analyze_portfolio({"holdings": holdings}, 35, FINANCE, FINANCE_PROFILE)
    assert a["total_value"] == 1_000_000
    titles = " ".join(i["title"] for i in a["insights"])
    assert "crypto" in titles.lower()
    assert any(r["bucket"] == "equity" and r["action"] == "add" for r in a["rebalance"])
    assert 0 <= a["investment_score"] <= 100
    assert a["retirement"]["corpus_needed"] > 0


def test_monthly_plan_puts_emergency_fund_first_and_uses_budget():
    profile = {**FINANCE_PROFILE, "emergency_fund_months": 3.0, "savings_balance": 180_000}
    plan = analyze_portfolio({"holdings": []}, 32, {**FINANCE, "income": 120_000}, {**profile, "monthly_income": 120_000})["plan"]
    assert plan["items"][0]["instrument"].startswith("Liquid fund")
    assert sum(i["monthly"] for i in plan["items"]) == plan["monthly_budget"]
    broke = analyze_portfolio({"holdings": []}, 32, FINANCE, {**FINANCE_PROFILE, "disposable_income": -5_000})["plan"]
    assert broke["items"] == [] and "Free cash" in broke["note"]


def test_projection_percentiles_are_ordered():
    points = project_portfolio(100_000, 10_000, 0.12, 0.18, 10, step_up=0.05)
    assert len(points) == 11
    last = points[-1]
    assert last["p10"] < last["median"] < last["p90"] and last["invested"] > 100_000


def test_health_goal_flags_unsafe_pace():
    goal = {"kind": "health", "metric": "weight_kg", "start_value": 90, "target_value": 70,
            "target_date": (date.today() + timedelta(days=62)).isoformat(), "created_on": date.today().isoformat()}
    plan = plan_goal(goal, 90, 30_000, 0.1)
    assert plan["status"] == "too_fast" and plan["suggestion"]["months"] > 2


def test_money_goal_feasibility():
    goal = {"kind": "money", "metric": "net_worth", "start_value": 300_000, "target_value": 1_000_000,
            "target_date": (date.today() + timedelta(days=5 * 365)).isoformat(), "created_on": date.today().isoformat()}
    plan = plan_goal(goal, 300_000, 30_000, 0.1)
    assert plan["status"] == "achievable" and 0 < plan["required_monthly"] < 18_000
    assert plan["milestones"][0]["target"] == 300_000


def test_streaks_and_habit_formation():
    today = date(2026, 11, 30)
    days = {today - timedelta(days=i) for i in range(21)}
    s = streaks(days, today)
    assert s["current"] == 21 and s["best"] == 21 and s["done_today"]
    assert streaks({today - timedelta(days=1)}, today)["current"] == 1
    assert habit_event("walk", 21)["ops"][0] == {"domain": "health", "field": "active", "mode": "set", "value": 1}
    assert habit_event("walk", 20) is None and habit_event("sleep", 100) is None


def test_digest_reports_changes_and_action():
    snap = {"health": {"overall_health_score": 60, "bmi": 28}, "finance": {"financial_stability_score": 70,
            "disposable_income": 1, "savings_balance": 1, "emergency_fund_months": 7}, "insurance": {"insurance_adequacy_score": 80}}
    later = {**snap, "health": {"overall_health_score": 55, "bmi": 28}}
    d = build_digest(later, snap, [], [], [])
    assert d["changes"][0]["delta"] == -5 and d["action"]["domain"] == "health"


# --- API --------------------------------------------------------------------

def test_investments_round_trip_and_projection():
    app, client = onboarded_client()
    empty = client.get("/investments", params={"user_id": USER}).json()
    assert empty["analysis"]["total_value"] == 0 and empty["catalog"]
    saved = client.put("/investments", json={"user_id": USER, "investment_inputs": {
        "holdings": [{"type": "index_fund", "name": "Nifty 50", "value": 200_000, "monthly_sip": 10_000}]}})
    assert saved.status_code == 200 and saved.json()["analysis"]["monthly_sip"] == 10_000
    projection = client.post("/investments/project", json={"user_id": USER, "years": 5}).json()
    assert len(projection["points"]) == 6
    bad = client.put("/investments", json={"user_id": USER, "investment_inputs": {"holdings": [{"type": "lottery"}]}})
    assert bad.status_code == 422
    app.state.db_engine.dispose()


def test_goals_crud():
    app, client = onboarded_client()
    target = (date.today() + timedelta(days=400)).isoformat()
    created = client.post("/goals", json={"user_id": USER, "name": "Lose weight", "kind": "health",
                                          "metric": "weight_kg", "target_value": 60, "target_date": target})
    assert created.status_code == 201
    goal = created.json()["goals"][0]
    assert goal["start_value"] == 65 and goal["plan"]["status"] in ("achievable", "stretch")
    mismatch = client.post("/goals", json={"user_id": USER, "name": "x", "kind": "money",
                                           "metric": "weight_kg", "target_value": 1, "target_date": target})
    assert mismatch.status_code == 422
    assert client.delete(f"/goals/{goal['id']}", params={"user_id": USER}).status_code == 200
    assert client.get("/goals", params={"user_id": USER}).json()["goals"] == []
    app.state.db_engine.dispose()


def test_checkins_toggle_and_form_habit():
    app, client = onboarded_client()
    payload = valid_onboarding_payload()
    payload["health_inputs"]["active"] = 0
    client.post("/onboard", json=payload)
    today = date.today()
    result = None
    for i in range(20, -1, -1):
        result = client.post("/checkins", json={"user_id": USER, "habit": "walk", "day": (today - timedelta(days=i)).isoformat()}).json()
    assert result["formed"] and "21 days" in result["formed"][0]["summary"]
    assert client.get("/inputs", params={"user_id": USER}).json()["health_inputs"]["active"] == 1
    walk = next(h for h in result["habits"] if h["key"] == "walk")
    assert walk["current"] == 21 and walk["formed"]
    untoggled = client.post("/checkins", json={"user_id": USER, "habit": "walk"}).json()
    walk_after = next(h for h in untoggled["habits"] if h["key"] == "walk")
    assert walk_after["current"] == 20 and not walk_after["done_today"]
    assert client.post("/checkins", json={"user_id": USER, "habit": "nope"}).status_code == 422
    app.state.db_engine.dispose()


def test_digest_send_is_once_per_week():
    app, client = onboarded_client()
    first = client.post("/digest/send", json={"user_id": USER}).json()
    second = client.post("/digest/send", json={"user_id": USER}).json()
    assert first["created"] and not second["created"]
    assert first["digest"]["action"]["text"]
    app.state.db_engine.dispose()


def test_cascade_and_future():
    app, client = onboarded_client()
    presets = client.get("/cascade/presets").json()["presets"]
    assert {p["key"] for p in presets} == set(PRESETS)
    loan = client.post("/cascade", json={"user_id": USER, "preset": "car_loan"}).json()
    cash = next(n for n in loan["nodes"] if n["id"] == "cash")
    free = next(m for m in cash["metrics"] if m["label"] == "Free cash / month")
    assert free["after"] < free["before"] and loan["corpus_delta"] < 0
    assert client.post("/cascade", json={"user_id": USER, "preset": "nope"}).status_code == 422
    future = client.post("/future", json={"user_id": USER}).json()
    assert [p["year"] for p in future["current"]] == future["horizons"]
    assert future["improved"][-1]["net_worth"] >= future["current"][-1]["net_worth"]
    app.state.db_engine.dispose()


def test_investments_raise_financial_stability():
    from finance_twin import FinanceTwin

    base = FinanceTwin().assess(FINANCE)
    linked = FinanceTwin().assess({**FINANCE, "_investments": {"total": 720_000, "liquid": 200_000, "monthly_sip": 20_000}})
    assert "investment_bonus" not in base
    assert linked["investment_bonus"] == 10
    assert linked["emergency_fund_months"] > base["emergency_fund_months"]
    assert linked["financial_stability_score"] > base["financial_stability_score"]
    assert linked["free_cash_after_investing"] == base["disposable_income"] - 20_000

    app, client = onboarded_client()
    before = client.get("/history", params={"user_id": USER, "limit": 1}).json()["snapshots"][0]["finance"]
    client.put("/investments", json={"user_id": USER, "investment_inputs": {
        "holdings": [{"type": "fd", "value": 300_000, "monthly_sip": 0}, {"type": "index_fund", "value": 400_000, "monthly_sip": 20_000}]}})
    after = client.get("/history", params={"user_id": USER, "limit": 1}).json()["snapshots"][0]["finance"]
    assert after["financial_stability_score"] > before["financial_stability_score"]
    assert after["liquid_investments"] == 300_000
    assert "_investments" not in client.get("/inputs", params={"user_id": USER}).json()["finance_inputs"]
    # Life events must not persist the runtime-only investment link.
    inactive = valid_onboarding_payload()
    inactive["health_inputs"]["active"] = 0
    client.post("/onboard", json=inactive)
    for i in range(20, -1, -1):
        result = client.post("/checkins", json={"user_id": USER, "habit": "walk",
                                                "day": (date.today() - timedelta(days=i)).isoformat()}).json()
    assert result["formed"]
    with app.state.session_factory() as session:
        from sqlalchemy import select

        from api import FinanceInputRecord
        assert all("_investments" not in r.payload for r in session.scalars(select(FinanceInputRecord)).all())
    app.state.db_engine.dispose()


def test_whatif_from_text_builds_overrides():
    app, client = onboarded_client()
    out = client.post("/whatif-from-text", json={"user_id": USER,
                                                 "text": "What if I lose 5 kg and get a 10% salary hike?"}).json()
    assert out["overrides"]["health"]["weight_kg"] == 60
    assert out["overrides"]["finance"]["income"] == 110_000
    app.state.db_engine.dispose()
