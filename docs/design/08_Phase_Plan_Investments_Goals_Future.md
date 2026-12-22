# 08 — Phase Plan: Investments, Goals, Future You, Cascades, Habits, Digest

Implementation plan for the next feature wave. Each phase is shippable on its own:
backend module → API endpoint → tests → UI. Status is updated as phases land.

| Phase | Feature | Backend | Frontend | Status |
|---|---|---|---|---|
| 1 | Investment Twin + Investments page | `investment_twin.py`, `/investments*` | `/investments` page | Done |
| 2 | Goal planner (idea 1) | `goal_planner.py`, `/goals*` | `/goals` page | Done |
| 3 | Cross-domain cascades (idea 2) | `cascade_engine.py`, `/cascade` | Cascade panel on Future page | Done |
| 4 | "Future you" timeline (idea 5) | `future_timeline.py`, `/future` | `/future` page | Done |
| 5 | Weekly digest (idea 6) | `digest.py`, `/digest` | Digest card on Alerts | Done |
| 6 | Habit check-ins & streaks (idea 7) | `digest.py` (streak maths), `/checkins` | Habits page section | Done |
| 7 | What-If Lab from chat (idea 9) | `/whatif-from-text` | "Open in What-If Lab" on answers | Done |
| 8 | Expert prompting | `narration_agent.py` persona + new context | — | Done |
| 9 | Model training upgrade | `training/*.py` CV tuning + model cards | `/model-cards` API (UI later) | Done — retrained 2026-11-30 (cardio AUC 0.79, diabetes AUC 0.96) |

---

## Phase 1 — Investment Twin

**Goal:** a complete investments view: holdings, allocation, risk, SIPs, projections, tax use, retirement gap, and an investment-only chat.

Inputs (`investment_inputs`, versioned like other twins):
- `holdings[]`: `{type, name, value, monthly_sip}`; types: `equity_mf, index_fund, elss, direct_equity, debt_mf, fd, ppf, epf, nps, gold, real_estate, crypto, cash`.
- `risk_profile`: `conservative | moderate | aggressive` (optional; derived from age + stability if absent).
- `retirement_age` (default 60).

Computation (deterministic, documented assumptions in code):
- Asset-class table: long-run nominal return, volatility, bucket (equity/debt/gold/alternative/cash), liquidity, lock-in, tax note.
- Allocation by bucket and by type; target allocation from age (equity ≈ 100 − age, bounded) shifted by risk profile and capped when the emergency fund < 6 months or stability < 40.
- Weighted expected return / volatility, diversification (Herfindahl), concentration warnings (crypto > 10 %, single holding > 40 %).
- Investment score 0–100: allocation fit, diversification, SIP rate vs 20 % of income, emergency-fund prerequisite, high-risk exposure.
- 80C usage (ELSS + PPF + EPF employee share up to ₹1.5 L) and NPS 80CCD(1B) ₹50k.
- Retirement: corpus need = annual expenses at retirement (6 % inflation) × 25; projected corpus = FV of holdings + step-up SIP; gap and required extra SIP.
- Monte Carlo projection (yearly p10/median/p90, lognormal returns) and invested-amount line.
- Rebalancing actions (sell/buy amounts per bucket) and plain-language insights.

API: `GET/PUT /investments`, `POST /investments/project` (SIP / lump-sum calculator with step-up), domain `investments` for `/query` (routes to finance twin + portfolio context).

UI: summary cards, donut allocation vs target, drift bars, holdings table editor, projection fan chart with sliders (SIP, step-up, years), SIP calculator, tax-saving meter, retirement gauge, rebalancing list, insights, investment chat.

## Phase 2 — Goal planner

Goals: `{name, kind: money|health, metric, target_value, target_date, start_value}`.
- Money: target corpus, months left, required monthly saving at expected return, feasibility vs free cash, monthly milestone path, progress from savings + portfolio.
- Health: weight / systolic BP / HbA1c / glucose with clinically safe pace limits (≤ 1 kg/week, HbA1c ≈ 0.5 %/3 months) and milestone path; progress auto-read from latest twin inputs.
- Progress is recomputed every time inputs change (chat updates, recalibration).

API: `GET/POST /goals`, `DELETE /goals/{id}`. UI: goal cards with progress ring, milestone chart (target path vs actual), feasibility badge, create form.

## Phase 3 — Cross-domain cascades

Preset life events (diabetes diagnosis, heart attack, start smoking, job loss, new car loan, salary hike, hospitalisation) are applied to a copy of the inputs. The engine runs all twins and builds a chain of nodes (event → health → insurance premium loading → monthly cash → savings / stability → 10-year retirement corpus) with exact before/after numbers. Read-only, nothing saved.

API: `GET /cascade/presets`, `POST /cascade`. UI: animated node chain with deltas.

## Phase 4 — "Future you" timeline

Projects scores at +1/3/5/10/20 years on two paths:
- Current path: ageing, typical adult weight gain (+0.5 kg/yr), systolic drift (+0.6 mmHg/yr), income +7 %/yr, expenses +6 %/yr, medical inflation eroding cover.
- Advice path: BMI toward 23, BP toward 120/80, no smoking, active, savings rate ≥ 20 %, cover sized to projected cost.
Each point runs the real twins (ML models included). API `POST /future`. UI: three score line charts (two paths), net-worth chart, list of assumptions and improvements applied.

## Phase 5 — Weekly digest

What changed in the last 7 days (score deltas vs the snapshot a week ago), dues in the next 7 days, goal progress, habit streaks and one suggested action from the weakest twin. Stored once per ISO week as a `weekly_digest` notification. API `GET /digest`, `POST /digest/send`. UI card on Alerts.

## Phase 6 — Habit check-ins & streaks

Habits: walk 30 min, no smoking, no alcohol, sleep 7 h, 5 servings fruit/veg, meditation, no impulse spend, track expenses.
Current and best streak, 30-day grid. Formed habits update the twin through the normal life-event pipeline (undoable):
- walk streak ≥ 21 days → `active = 1`; no-smoking ≥ 30 days → `smoke = 0`; no-alcohol ≥ 30 days → `alco = 0`.
API `GET/POST /checkins`. UI: habit grid with streak flames on the Goals page.

## Phase 7 — What-If Lab from chat

`POST /whatif-from-text` converts free text ("what if I lose 5 kg and cut 5000 spending") into What-If Lab overrides using the existing advice parser. Advisor answers to questions get an "Open in What-If Lab" button; the lab reads `?q=` and pre-sets sliders.

## Phase 8 — Expert prompting

Advisor persona is a team: an internal-medicine physician (cardiometabolic focus), a SEBI-registered investment adviser / CFP, and an IRDAI-licensed insurance adviser. Investment chat adds portfolio, allocation drift, retirement gap and tax use to the prompt; all chats receive active goals. The rules keep personal numbers computed-only and require professional reasoning for anything un-modelled.

## Phase 9 — Model training

- Stratified 5-fold CV grid search (depth, leaf size, max_features) scored on ROC-AUC with Brier reported.
- Monotonic clinical constraints on both models (diabetes: age, hypertension, heart disease, BMI, HbA1c, glucose ↑).
- Held-out metrics + calibration bins written to `models/*_model_card.json`.
- Random forest kept so SHAP explanations continue to work.

Retrain: `python training/train_cardio_model.py` and `python training/train_diabetes_model.py --balanced`.

## Later ideas (not scheduled)
Document upload (lab reports / policy PDFs), family twins, policy comparison, streaming answers, PDF twin report.
