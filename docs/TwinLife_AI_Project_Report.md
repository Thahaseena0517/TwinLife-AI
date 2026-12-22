# TwinLife AI — Project Development & Technical Report

> **Platform:** TwinLife AI — Autonomous Multi-Domain Digital Twin Platform (Health · Finance · Insurance · Investments)  
> **Generated:** 2026-12-22  
> **Disclaimer:** Academic/demonstration software using synthetic data. Outputs are illustrative guidance, not licensed medical, financial, or insurance advice.

---

## 1. Project Overview & High-Level Architecture

**TwinLife AI** models an individual across **Health**, **Financial**, **Insurance**, and **Investment** domains inside one interconnected digital twin. It combines deterministic clinical and financial formulas, monotonic Random Forest ML classifiers with TreeSHAP explainability, a ChromaDB RAG guideline pipeline, a LangGraph orchestrator, a Gemini tool-calling treatment agent, Gemini multimodal document extraction, proactive monitoring, and a React 19 interactive web application.

```mermaid
flowchart TD
    UI["React 19 + Vite + TypeScript UI<br/>(Dashboard, Twins, Advisor, Lab, Future, Documents, Model Trust)"]
    API["FastAPI Backend (api.py)<br/>SQLAlchemy ORM (SQLite / PostgreSQL)"]

    subgraph Core["Deterministic Formulas & Digital Twins"]
        F["formulas.py<br/>(BMI, BP, Framingham, DTI, Savings, Scores)"]
        HT["HealthTwin (health_twin.py)<br/>Cardio & Diabetes RF + SHAP + Condition Penalties"]
        FT["FinanceTwin (finance_twin.py)<br/>Stability + Monte Carlo Forecast"]
        IT["InsuranceTwin (insurance_twin.py)<br/>5-yr Costs, Riders, Policy Portfolio"]
        INVT["InvestmentTwin (investment_twin.py)<br/>Allocation, SIP, Tax, Retirement"]
    end

    subgraph Intel["Agentic, RAG & Planning Layers"]
        QR["query_refiner.py<br/>(Typo/Shorthand Cleanup + Guard)"]
        EE["event_engine.py<br/>(Life Events, Dues, Undo)"]
        SE["scenario_engine.py<br/>(What-Ifs, Diet Pathways, Advice Sim)"]
        ORCH["orchestrator.py (LangGraph)<br/>Keyword + Gemini Router"]
        RAG["rag_agent.py<br/>ChromaDB + all-MiniLM-L6-v2"]
        SIM["combined_simulator.py<br/>Gemini Function Calling (4 Tools)"]
        NAR["narration_agent.py<br/>Multi-Persona Gemini Narration"]
        DOC["document_parser.py<br/>Gemini Multimodal + Sample PDFs"]
        PLAN["goal_planner.py · cascade_engine.py<br/>future_timeline.py · digest.py"]
    end

    UI <-->|"/api/*"| API
    API --> QR --> EE --> ORCH
    API --> DOC --> EE
    API --> PLAN
    INVT --> FT
    HT --> IT
    FT --> IT
    ORCH --> HT & FT & IT & RAG & SIM & NAR
    HT & FT & IT --> F
```

---

## 2. Development Environment Setup

### Prerequisites
- **Python:** `3.12+` (local virtual environment at `.venv`)
- **Node.js:** `20.19+` or `22.12+` (required by Vite `8`)
- **API Key:** Google Gemini API key (`GEMINI_API_KEY`) from Google AI Studio

### Backend Dependencies (`requirements.txt`)
- **Numeric / ML:** `numpy>=2.0.0`, `pandas>=2.2.0`, `scipy>=1.13.0`, `scikit-learn>=1.5.0`, `joblib>=1.4.0`
- **Explainability:** `shap>=0.52.0`, `numba>=0.60.0`, `llvmlite>=0.43.0`, `matplotlib>=3.9.0`
- **LLM & Orchestration:** `google-genai>=2.16.0`, `python-dotenv>=1.0.0`, `langgraph>=0.1.0`
- **RAG Pipeline:** `langchain>=0.2.0`, `langchain-community>=0.2.0`, `langchain-huggingface>=0.1.0`, `chromadb>=0.5.0`, `sentence-transformers>=3.0.0`
- **API, Persistence & Scheduling:** `fastapi>=0.110.0`, `uvicorn>=0.30.0`, `sqlalchemy>=2.0.0`, `psycopg2-binary>=2.9.0`, `pydantic>=2.7.0`, `apscheduler>=3.10.0`
- **Testing:** `pytest>=7.4.0`

### Frontend Dependencies (`frontend/package.json`)
- **Framework & Routing:** `react@^19.3.1`, `react-dom@^19.3.1`, `react-router-dom@^7.18.6`
- **Build & Typing:** `vite@^8.3.8`, `@vitejs/plugin-react@^6.3.0`, `typescript@^7.0.2`, `tailwindcss@^4.3.5`, `@tailwindcss/vite@^4.3.5`
- **Data, Motion & 3D:** `@tanstack/react-query@^5.108.4`, `framer-motion@^14.14.0`, `three@^0.187.0`, `@react-three/fiber@^9.8.2`, `lucide-react@^1.79.0`
- **Fonts:** `@fontsource-variable/inter`, `@fontsource-variable/space-grotesk`

### Setup Steps (Windows PowerShell)
```powershell
# 1. Backend environment
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-lock.txt

# 2. Environment variables
copy .env.example .env
# Add GEMINI_API_KEY=<your_key>
# Optional: DATABASE_URL=postgresql+psycopg2://user:password@localhost:5432/twinlife

# 3. Frontend dependencies
cd frontend; npm ci; cd ..

# 4. Run development servers (two terminals)
.\.venv\Scripts\python.exe -m uvicorn api:app --host 127.0.0.1 --port 8000 --reload
cd frontend; npm run dev
```

- **Dev Routing:** Vite proxies `/api/*` to `http://127.0.0.1:8000` (configured in `frontend/vite.config.ts`), avoiding CORS configuration during development.
- **Production Serving:** `serve.py` serves the built `frontend/dist` bundle with gzip compression, long-lived asset caching, SPA route fallback, and mounts the FastAPI app at `/api`.
- **Database Default:** SQLite file stored locally at `data/twinlife.sqlite3` (ignored by `.gitignore`); switchable to PostgreSQL via `DATABASE_URL`.
- **Vector Store:** Pre-indexed ChromaDB store located in `data/chroma_db/`.

---

## 3. Dataset Collection & Preparation

### 3.1 Cardiovascular Disease Dataset
- **File:** `data/cardio_train.csv` (Kaggle Cardiovascular Disease dataset, semicolon-separated, `70,000` raw rows).
- **Target:** `cardio` (`0` = no CVD, `1` = CVD).
- **Final Held-Out Test Split:** `13,709` rows (`49.46%` positive class rate, per `models/cardio_model_clinical_card.json`).
- **Features Used (10):** `age_years`, `gender`, `bmi`, `ap_hi`, `ap_lo`, `cholesterol`, `gluc`, `smoke`, `alco`, `active`.

### 3.2 Diabetes Prediction Dataset
- **File:** `data/diabetes_prediction_dataset.csv` (`100,000` raw rows).
- **Target:** `diabetes` (`0` / `1`, imbalanced ~`8.5%–8.8%` positive rate).
- **Final Held-Out Test Split:** `19,230` rows (`8.82%` positive class rate, per `models/diabetes_model_card.json`).
- **Features Used (15):** `age`, `hypertension`, `heart_disease`, `bmi`, `HbA1c_level`, `blood_glucose_level`, one-hot `gender` (3 columns), and one-hot `smoking_history` (6 columns including `'No Info'`).

### 3.3 Authoritative RAG Guideline Corpus (`data/guidelines/`)
| Document | Source | Key Topics |
|---|---|---|
| `cardiovascular_guidelines.txt` | AHA/ACC 2019 | BP staging, cholesterol, Framingham risk, lifestyle |
| `diabetes_management_guidelines.txt` | ADA 2024 | Glucose thresholds, HbA1c targets, management |
| `financial_planning_guidelines.txt` | RBI/SEBI | DTI, savings benchmarks, emergency funds, investing |
| `insurance_planning_guidelines.txt` | IRDAI | Sum insured adequacy, premium ratios, riders |
| `general_wellness_guidelines.txt` | WHO/ICMR | BMI, physical activity, nutrition, screening |

### 3.4 Synthetic Demo Personas & Sample Documents
- **Demo Personas (`frontend/src/lib/personas.ts`):** Five synthetic profiles showcasing different parts of the platform — `Ananya` (all-round + investments + policies), `Rahul` (diabetic, hypertensive smoker), `Meera` (heavy EMIs, low savings), `Vikram` (coverage & renewal gaps), and `Neha` (mixed portfolio & tax/retirement gap).
- **Synthetic Sample PDFs (`document_parser.py`):** Three pure-Python watermarked demo PDFs (`synthetic_lab_report.pdf`, `synthetic_health_policy.pdf`, `synthetic_salary_slip.pdf`) generated on demand via `GET /documents/samples/{key}` so document upload can be tested without real personal documents.

---

## 4. Data Preprocessing / Data Cleaning

### 4.1 Cardiovascular Model (`training/train_cardio_model.py`)
1. Read semicolon-separated CSV (`pd.read_csv(path, sep=";")`).
2. Convert age from days to whole years: `age_years = age // 365`.
3. Derive BMI: `bmi = round(weight / ((height / 100) ** 2), 1)`.
4. Drop physiologically invalid blood pressure rows where `ap_lo > ap_hi`.
5. Filter to plausible physiological ranges:
   - `height ∈ [130, 210] cm`
   - `weight ∈ [30, 200] kg`
   - `ap_hi ∈ [80, 220] mmHg`
   - `ap_lo ∈ [50, 140] mmHg`
6. Stratified 80/20 train/test split (`random_state=42`).

### 4.2 Diabetes Model (`training/train_diabetes_model.py`)
1. Drop exact duplicate rows (`~3,854` duplicates) **before** splitting to eliminate train/test leakage.
2. One-hot encode `gender` (`drop_first=False`, retaining `Female`, `Male`, `Other`).
3. One-hot encode `smoking_history` (retaining all 6 categories including `'No Info'`).
4. Stratified 80/20 train/test split (`random_state=42`).
5. **Conservative Inference Mapping:** Non-smokers are mapped to `smoking_No Info` instead of assuming `never`; a **measured `hba1c`** is strictly required (fasting glucose is never used to fabricate an HbA1c value).

### 4.3 RAG Text Preprocessing (`rag_agent.py`)
- Chunked using LangChain's `RecursiveCharacterTextSplitter` with `chunk_size=2000`, `chunk_overlap=200`, and separator hierarchy `["\n\n", "\n", ". ", " ", ""]`.
- Embedded locally using `sentence-transformers/all-MiniLM-L6-v2` with normalized vectors (`normalize_embeddings=True`).
- Stored in ChromaDB (`hnsw:space: cosine`) with source filename and chunk index metadata.

### 4.4 API, User Input & Document Validation (`api.py`, `document_parser.py`)
- Strict Pydantic v2 schemas with `extra="forbid"`, explicit numeric bounds (e.g. `hba1c ∈ (2, 20]`, `age ∈ [1, 120]`, `income > 0`, `sum_insured >= 0`).
- Uploaded documents validated for allowed MIME types (`application/pdf`, `image/png`, `image/jpeg`, `image/webp`), valid base64 encoding, and a `10 MB` file size limit.
- Extracted document fields are type-checked, range-clamped, deduplicated, and presented for human review/edit before anything is persisted.
- `json_safe()` converts NumPy scalars and non-finite floats (`inf`, `NaN`) into valid JSON values.

---

## 5. Initial Module Implementation

| Module | File | Responsibility |
|---|---|---|
| **Module 1** | `formulas.py` | Pure deterministic functions: BMI, WHO obesity class, ACC/AHA BP staging, Framingham 10-yr CVD risk, ADA glucose indicator, DTI ratio, savings rate, emergency-fund months, financial stability score, affordability score, coverage adequacy ratio, premium affordability ratio, insurance adequacy score. |
| **Module 2** | `training/train_cardio_model.py`, `training/train_diabetes_model.py`, `training/model_card.py` | Monotonic Random Forest training, optional 3-fold stratified CV grid search (`--tune`), calibration curves, and JSON model card generation. |
| **Module 3A** | `health_twin.py` | Loads `cardio_model_clinical.pkl` (`clinical_monotonic_v2`) and `diabetes_model.pkl`, applies cohort habit odds multipliers (`HABIT_ODDS_RATIOS`), computes TreeSHAP explanations, 5-component weighted health score (BMI 25%, BP 25%, Cardio 25%, Diabetes 15%, Framingham 10%), and capped diagnosed-condition penalty (max 35 pts). |
| **Module 3B** | `finance_twin.py` | Deterministic financial assessment, optional Investment Twin link (`+10` max investing bonus + liquid funds counted in emergency fund), `affordability_for(cost)`, and seeded Monte Carlo cash-flow forecasts. |
| **Module 3C** | `insurance_twin.py` | 5-year condition-specific medical cost estimates, health rider gap analysis, non-health policy portfolio tracking, and illustrative `10×` annual income life-cover benchmark. |
| **Module 4** | `combined_simulator.py` | Autonomous Gemini tool-use agent with 4 deterministic tools (`check_affordability`, `check_insurance_coverage`, `get_cheaper_alternative`, `get_health_context`) and full `tool_trace`. |
| **Module 5** | `rag_agent.py` | Persistent ChromaDB + MiniLM embedding pipeline (`build_index`, `retrieve`, `retrieve_with_metadata`). |
| **Module 6** | `orchestrator.py` | LangGraph state graph routing queries (deterministic keyword regex → Gemini fallback) across twins, RAG, optional simulation, and narration. |
| **Module 7** | `narration_agent.py` | Gemini narration layer with domain-expert team persona (physician / SEBI-style CFP / IRDAI-style advisor), grounding rules, before→after formatting, and retry/backoff handling. |
| **Module 8** | `monitoring_agent.py` | Snapshot comparison rules (`health drop > 10`, `DTI > 0.40`, `savings < 10%`, `insurance drop > 15`, new rider gaps) and standalone APScheduler runner. |
| **Module 9** | `recommendation_engines.py` | Tiered investment advice, `purchase_impact_simulator`, and `lifestyle_impact_simulator`. |

### Additional Intelligence & Expansion Modules
- **`query_refiner.py`:** Cleans typos/shorthand before routing; `validate_refinement` rejects rewrites that alter amounts, negations, or fact/question intent.
- **`event_engine.py`:** Extracts factual life events (loans, purchases, income, expenses, borrowing/repayment/lending, subscriptions, conditions, episodes, diet logs, readings, habits, policies, riders), asks follow-up questions (`needs`), reverts stored events, and computes scheduled dues & alerts.
- **`scenario_engine.py`:** Deterministic what-if calculator (`analyze_question`), food pathway sensitivity (`lifestyle_pathways`), and `advice_to_changes` for in-chat advice simulation.
- **`investment_twin.py`:** Portfolio allocation vs age/risk target, Herfindahl diversification, drift/rebalance plan, Monte Carlo wealth projections, 80C/80CCD(1B) tax room, retirement readiness, and monthly investment plan.
- **`goal_planner.py`:** Reverse-plans money and health goals into monthly requirements with clinically safe pace guardrails (`weight ≤ 4 kg/mo`, `systolic BP ≤ 5 mmHg/mo`, `HbA1c ≤ 0.35%/mo`, `glucose ≤ 10 mg/dL/mo`).
- **`cascade_engine.py`:** Models how 8 preset life events ripple across health → insurance → cash flow → savings → 10-year wealth.
- **`future_timeline.py`:** Projects all three twin scores at `+0, +1, +3, +5, +10, +20` years on **Current** vs **Follow the advice** paths.
- **`digest.py`:** Daily habit check-in streaks (auto-updating the twin at 21-day walk / 30-day smoke-free / 30-day alcohol-free milestones) and weekly digest summaries.
- **`document_parser.py`:** Gemini multimodal extraction for lab reports, insurance policies, and salary slips, plus pure-Python synthetic sample PDF generation.

---

## 6. User Interface / Prototype Development

Built with **React 19 + TypeScript + Tailwind v4 + Framer Motion + React Three Fiber** in a responsive dark black-and-gold theme (`frontend/src/index.css`) with per-page code splitting (`frontend/src/App.tsx`).

| Route | Page | Key Features |
|---|---|---|
| `/` | Landing | 3D faceted head hologram (Lee Perry-Smith scan, CC BY 3.0) with 2D orb fallback, active twin score readout, guided tour launch. |
| `/onboard` | Calibrate Twin | 4-step wizard, **Via form / Via document** toggle, demo personas, live formula readout, diagnosed conditions picker, optional `HbA1c (%)`, build animation sequence. |
| `/dashboard` | Dashboard | Health/Finance/Insurance score rings, Cardio & Diabetes risk gauges, tabbed Heart/Diabetes SHAP diverging bar chart, cash flow breakdown, coverage & key signals. |
| `/twin/health` | Health Twin | Health score, conditions & habits, risk gauges, SHAP panel, health timeline, health-scoped chat drawer. |
| `/twin/finance` | Financial Twin | Stability score, commitments & dues, cash flow, investing bonus link, finance timeline, finance-scoped chat drawer. |
| `/twin/insurance` | Insurance Twin | Adequacy score, policy list, **Manage policies** add/edit/delete editor with confirmed renewal dates, life-cover gap, rider analysis, insurance-scoped chat drawer. |
| `/investments` | Investments | Score, adviser insights, monthly investing plan, allocation vs target donut, rebalance plan, Monte Carlo projection sliders, retirement gauge, 80C/80CCD(1B) tax meters, goal SIP calculator, holdings editor, investment chat drawer. |
| `/goals` | Goals & Habits | Reverse-planned money/health goals with feasibility badges & milestone charts, plus 30-day daily habit check-in grid with streak tracking. |
| `/future` | Future You | Interactive 20-year scrubber comparing *Carry on as now* vs *Follow the advice* across scores, net worth, and health markers, plus **Cross-domain ripple effects** cascade node chain. |
| `/simulate` | What-If Lab | Parallel timeline comparison, presets, health/finance/insurance sliders, 12-month Monte Carlo savings fan chart, purchase impact tab, `?q=` pre-fill from chat. |
| `/chat` | AI Advisor | Thread sidebar (search, rename, delete), twin-update & revert cards, scenario cards, advice simulation modal, RAG citations, agent execution trace, voice input. |
| `/history` | Time Machine | Animated trajectory chart, snapshot scrubber/playback, *vs first* / *vs previous* deltas, filterable life-events timeline. |
| `/documents` | Documents | Drag-and-drop PDF/photo upload, synthetic sample PDF **Test now** & **Download**, diff preview table with editable values, extra notes, save as undoable life event + instant **Undo**. |
| `/alerts` | Alerts | Watchdog threshold alerts, dues & renewal alerts (with historical status reconciliation), weekly digest card. |
| `/models` | Model Trust | Model cards, ROC-AUC/PR-AUC/Brier/Accuracy/F1/CV metrics, calibration curve vs ideal diagonal, monotonic clinical constraints & violation counts, hyperparameters, research caveats. |

**Global UX:** `Ctrl+K` command palette (`CommandPalette.tsx`), guided demo tour (`DemoTour.tsx`), motion toggle respecting `prefers-reduced-motion`, toast notifications, and backend offline indicator.

---

## 7. Backend Development / Algorithm Implementation

### 7.1 Persistence Layer (`api.py`, SQLAlchemy)
Versioned append-style input and history tables:
`users`, `health_inputs`, `finance_inputs`, `insurance_inputs`, `investment_inputs`, `snapshots`, `notifications`, `chat_history`, `chat_threads`, `life_events`, `goals`, `habit_checkins`.

### 7.2 REST API Endpoints (`api.py`)
| Endpoint | Purpose |
|---|---|
| `GET /health` | Liveness check |
| `POST /onboard`, `GET /inputs` | Store/retrieve versioned inputs (supports `replace_conditions`) |
| `POST /assess`, `GET /history` | Compute & save twin snapshot, trigger watchdog alerts, list history |
| `PUT /policies` | Add/edit/remove non-health insurance policies & re-assess |
| `POST /simulate`, `POST /simulate-advice`, `POST /whatif`, `POST /whatif-from-text` | Non-persisted simulations, advice testing, purchase impact, chat-to-slider parsing |
| `POST /query`, `GET /chat-history`, `PATCH/DELETE /chat-threads/{id}` | Full advisor pipeline + thread management |
| `GET /events`, `POST /events/{event_id}/undo`, `GET /dues` | Life-event timeline, direct undo, payment & renewal schedule |
| `GET /notifications`, `POST /notifications/read` | Watchdog, dues, and digest notifications |
| `GET/PUT /investments`, `POST /investments/project` | Investment Twin storage, analysis, and Monte Carlo projections |
| `GET/POST /goals`, `DELETE /goals/{id}` | Goal planning & tracking |
| `GET/POST /checkins` | Daily habit check-ins, streaks, and auto-formed twin events |
| `GET /digest`, `POST /digest/send` | Weekly digest computation & notification creation |
| `GET /cascade/presets`, `POST /cascade` | Cross-domain life-event ripple simulations |
| `POST /future` | 20-year dual-path projection |
| `GET /model-cards` | ML model cards & calibration data |
| `GET /documents/samples`, `GET /documents/samples/{key}`, `POST /documents/extract`, `POST /documents/apply` | Synthetic sample PDFs, Gemini multimodal extraction, and undoable import |

### 7.3 Machine Learning Model Performance (Held-Out Test Cards)

| Metric | Cardiovascular (`cardio_model_clinical.pkl`) | Diabetes Balanced (`diabetes_model.pkl`) |
|---|---|---|
| Algorithm | `RandomForestClassifier` (monotonic) | `RandomForestClassifier` (`class_weight="balanced"`, monotonic) |
| Key Hyperparameters | `n_estimators=200`, `max_depth=8`, `min_samples_leaf=20`, `max_features=0.5` | `n_estimators=200`, `max_depth=8`, `min_samples_leaf=40`, `max_features=0.5` |
| Dataset & Test Size | `cardio_train.csv` · `13,709` rows | `diabetes_prediction_dataset.csv` · `19,230` rows |
| **ROC-AUC** | `0.7915` (CV: `0.7874`) | `0.9614` (CV: `0.9638`) |
| **PR-AUC** | `0.7674` | `0.8455` |
| **Brier Score** | `0.1915` | `0.1026` |
| **Accuracy / F1** | `72.69%` / `0.7053` | `89.63%` / `0.5966` |
| Monotonic Constraints | `age_years (+1)`, `bmi (+1)`, `ap_hi (+1)`, `ap_lo (+1)`, `cholesterol (+1)`, `gluc (+1)`, `smoke (+1)`, `alco (+1)`, `active (-1)` | `age (+1)`, `hypertension (+1)`, `heart_disease (+1)`, `bmi (+1)`, `HbA1c_level (+1)`, `blood_glucose_level (+1)` |
| Direction Violations | **`0 / 13,709`** across all 9 constrained features | Enforced by `monotonic_cst` |

- **Habit Odds Adjustment (`health_twin.py`):** Because self-reported habit columns in `cardio_train.csv` had weak/confounded empirical signal, `HealthTwin` predicts the base risk with neutral habits and applies cohort odds multipliers (`smoke: 2.0×`, `alco: 1.25×`, `inactive: 1.3×`), also reflecting their exact marginal probability contributions inside SHAP outputs.
- **Health Composite Score:** `0.25·BMI + 0.25·BP + 0.25·Cardio + 0.15·DiabetesIndicator + 0.10·Framingham`, minus diagnosed-condition penalty (capped at `35`).

### 7.4 Projection & Simulation Assumptions
- **Monte Carlo Savings (`finance_twin.py`):** Monthly normal variation on income (`5%`) and variable expenses (`10%`), fixed expenses & EMIs constant, seeded for reproducibility.
- **Monte Carlo Wealth (`investment_twin.py`):** Lognormal monthly returns with yearly step-up SIPs and cross-bucket correlation (`0.2`).
- **Future You (`future_timeline.py`):** Income `+7%/yr`, expenses `+6%/yr`, medical inflation `+10%/yr`, EMIs cleared after year 5, savings rate `3.5%/yr`, current path drift (`+0.5 kg/yr`, `+0.6/+0.3 mmHg/yr`) vs advice path (BMI→23, BP→120/80, healthy habits, ≥20% savings rate, 6-mo buffer first, excess invested at `≥10%/yr`, cover maintained).

---

## 8. Integration of Initial Modules

1. **Cross-Twin Runtime Dependency Chain (`api.py`):**
   - `load_inputs()` injects the latest **Investment Twin** summary (`_investments`) into **Finance Twin** so liquid funds count toward emergency-fund months and investing discipline adds up to `+10` bonus stability points.
   - `run_twins()` executes **HealthTwin → FinanceTwin → InsuranceTwin**, passing health risks and diagnosed conditions into 5-year medical cost estimates & rider gap checks, and deriving annual income from monthly income when unset.
2. **End-to-End Advisor Pipeline (`POST /query`):**
   `query_refiner` → `event_engine` (revert / detect / complete pending) → `apply_life_events` (versioned inputs + snapshot + watchdog alerts) → `Orchestrator` LangGraph (`route` → twin nodes → `rag` → optional `combined_simulator` → `narration_agent` enriched with active goals, investments, commitments, dues, and recent events) → persisted to `chat_history`.
3. **Unified Undoable Event Pipeline:**
   Chat-reported facts, formed **habit streaks** (`digest.py`), and confirmed **document imports** (`document_parser.py`) all flow through `apply_life_events()`, generating consistent `LifeEvent` records with `previous` state, `changes`, `factor_impacts`, and `health_impacts`. Any of them can be reverted via the advisor or `POST /events/{event_id}/undo`.
4. **Proactive Dues & Alert Reconciliation:**
   `GET /notifications` automatically runs `sync_due_alerts()` (instalments, informal debts, receivables, confirmed policy renewals, missing vehicle insurance) and `ensure_weekly_digest()`, reconciling earlier renewal alerts as `historical` when no longer current.
5. **Frontend State Synchronization:**
   Shared React Query cache invalidation (`useRefreshTwin` in `frontend/src/lib/queries.ts`) updates Dashboard, Twin pages, Time Machine, Alerts, Investments, Goals, Future You, What-If Lab, and Digest together whenever inputs change.
6. **Recent Integration Fixes Completed (2026-12-22):**
   - Updated `HealthRiskPanels.tsx` cardio version check from `"smoking_monotonic_v1"` → `"clinical_monotonic_v2"` so the Cardiovascular gauge and Heart SHAP panel render on current snapshots.
   - Added optional `hba1c` input + validation to `Onboarding.tsx` and `types.ts` so the Diabetes ML model and Diabetes SHAP can be enabled directly during calibration.
   - Connected `CascadePanel.tsx` on `Future.tsx`, built `Models.tsx` (`/models`), added `PoliciesEditor.tsx` + `PUT /policies` on `InsuranceTwin.tsx`, added medical conditions toggle chips + `replace_conditions` to `Onboarding.tsx`, and built `DocumentImportCard.tsx` + `Documents.tsx` (`/documents`) with synthetic sample PDFs and instant undo.

---

## 9. Verification & Current Limitations

### Verification Commands
```powershell
# Offline test suite (unit, API & behaviour bank)
.\.venv\Scripts\python.exe -m pytest -q

# Advisor behaviour report (routing, updates & calculations)
.\.venv\Scripts\python.exe -m evaluation.eval_scenarios

# Frontend type-check & production build
cd frontend; npm run build
```

### Known Limitations & Next-Step Ideas
- Cross-sectional ML datasets classify existing disease status rather than validated future event probabilities.
- Multi-user authentication/encryption is not yet implemented (`user_id` is stored client-side in `localStorage`).
- No payment ledger yet for marking EMIs paid / receivables settled without chat.
- Advisor narration uses client-side typewriter animation rather than SSE token streaming.
- APScheduler (`monitoring_agent.py`) is currently standalone rather than wired into the FastAPI lifespan.

---

## 10. Git Push Checklist (Windows PowerShell)

```powershell
cd d:\3\TwinLife-AI
git status                  # Confirm .env, node_modules/, dist/, .venv/, *.sqlite3, models/*.pkl are ignored
git branch                  # Confirm active branch name
git remote -v               # Confirm remote URL
git add .
git commit -m "Fix cardio v2 UI, add HbA1c input, cascade, model trust, policy editor, and document import"
git pull origin main --rebase
git push -u origin main
```
