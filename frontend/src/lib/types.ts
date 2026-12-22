export type Gender = "male" | "female";

export type HealthInputs = {
  conditions?: string[];
  age: number;
  gender: Gender;
  height_cm: number;
  weight_kg: number;
  ap_hi: number;
  ap_lo: number;
  cholesterol: 1 | 2 | 3;
  gluc: 1 | 2 | 3;
  smoke: 0 | 1;
  alco: 0 | 1;
  active: 0 | 1;
  blood_glucose_level: number;
  hba1c?: number | null;
};

export type FinanceInputs = {
  income: number;
  fixed_expenses: number;
  variable_expenses: number;
  emis: number;
  savings_balance: number;
};

export type InsuranceInputs = {
  sum_insured: number;
  annual_premium: number;
  annual_income?: number | null;
  existing_riders: string[];
  policies?: Policy[];
};

export type OnboardPayload = {
  user_id: string;
  health_inputs: HealthInputs;
  finance_inputs: FinanceInputs;
  insurance_inputs: InsuranceInputs;
  replace_conditions?: boolean;
};

export type ShapFeature = { feature: string; impact: number; model: string };

export type DiabetesRisk = { probability: number; label: string; hba1c: number; hba1c_estimated: boolean; diagnosed: boolean };

export type HealthProfile = {
  bmi: number;
  obesity_class: string;
  hypertension_stage: string;
  cardio_risk: { probability: number; label: string };
  cardio_model_version?: string;
  diabetes_indicator: string;
  diabetes_risk?: DiabetesRisk | null;
  diabetes_unavailable_reason?: "missing_hba1c" | "model_unavailable" | null;
  diabetes_shap?: ShapFeature[];
  conditions?: string[];
  condition_penalty?: number;
  framingham_10yr_risk: number;
  overall_health_score: number;
  shap_top_features: ShapFeature[];
};

export type FinanceProfile = {
  dti_ratio: number;
  savings_rate: number;
  emergency_fund_months: number | null;
  financial_stability_score: number;
  disposable_income: number;
  monthly_income: number;
  monthly_expenses: number;
  savings_balance: number;
  stability_base?: number;
  investment_bonus?: number;
  investments_total?: number;
  liquid_investments?: number;
  monthly_investing?: number;
  free_cash_after_investing?: number;
  net_worth?: number;
};

export type InsuranceProfile = {
  estimated_future_cost: number;
  cost_breakdown: Record<string, number>;
  coverage_adequacy_ratio: number | null;
  premium_affordability_ratio: number;
  rider_analysis: { recommended: string[]; existing: string[]; gaps: string[]; gap_count: number };
  insurance_adequacy_score: number;
  portfolio?: Portfolio;
  disclaimer: string;
};

export type PolicyType = "vehicle" | "life" | "home" | "travel" | "health_topup" | "gadget" | "other";
export type Policy = { type: PolicyType; name: string; cover: number; premium: number; renewal_date: string | null; renewal_confirmed?: boolean };
export type Portfolio = {
  policies: Policy[];
  health_cover: number;
  total_annual_premium: number;
  life_cover: number;
  life_cover_recommended: number;
  life_cover_gap: number;
  types_held: string[];
};

export type DueStatus = "overdue" | "expired" | "missing" | "outstanding" | "due_soon" | "upcoming";
export type Due = {
  kind: "instalment" | "debt" | "receivable" | "renewal" | "missing_policy";
  domain: Twin;
  title: string;
  amount: number;
  due_date: string | null;
  status: DueStatus;
  detail: string;
};

export type Snapshot = {
  snapshot_id: number;
  user_id: string;
  created_at: string;
  health: HealthProfile;
  finance: FinanceProfile;
  insurance: InsuranceProfile;
};

export type Profiles = { health: HealthProfile; finance: FinanceProfile; insurance: InsuranceProfile };

export type ToolCall = { tool: string; input: Record<string, unknown>; result: Record<string, unknown> };

export type Notification = {
  id: number;
  created_at: string;
  type: string;
  severity: "info" | "warning";
  message: string;
  data: Record<string, unknown>;
  snapshot_id: number | null;
  domain?: Twin;
  read: boolean;
  historical?: boolean;
};

export type ChatMessage = {
  chat_id: number;
  created_at: string;
  query: string;
  routing: { twins?: string[]; mode?: string; simulate?: boolean };
  pipeline: string[];
  narration: string;
  narration_error: string | null;
  citations: { source: string; score: number | null; excerpt: string }[];
  simulation: null | { error: string } | { recommendation: string; tool_trace: ToolCall[]; iterations: number };
  thread_id?: string;
  domain?: ChatDomain | null;
  refined_query?: string | null;
  context_turns?: number;
  scenarios?: Scenario[];
  updates?: LifeEvent[];
  reverted?: { id: number; summary: string; changes: LifeEvent["changes"] }[];
  pending_questions?: string[];
  simulatable?: string[];
};

export type Commitment = {
  item: string;
  emi: number;
  months?: number | null;
  start?: string;
  end?: string | null;
  lender?: string;
  principal?: number;
  informal?: boolean;
  receivable?: boolean;
};

export type Twin = "health" | "finance" | "insurance";
/** Chat scopes: the three twins plus the Investments page (runs on the finance twin). */
export type ChatDomain = Twin | "investments";

export type AssetType =
  | "equity_mf" | "index_fund" | "elss" | "direct_equity" | "debt_mf" | "fd" | "ppf" | "epf" | "nps"
  | "gold" | "real_estate" | "crypto" | "cash";
export type Bucket = "equity" | "debt" | "gold" | "alternative" | "cash";
export type Holding = { type: AssetType; name: string; value: number; monthly_sip: number };
export type RiskProfile = "conservative" | "moderate" | "aggressive";
export type InvestmentInputs = { holdings: Holding[]; risk_profile: RiskProfile | null; retirement_age: number };
export type AssetInfo = { type: AssetType; label: string; bucket: Bucket; ret: number; vol: number; lock_years: number; tax: string };
export type Insight = { severity: "info" | "warning"; title: string; detail: string };

export type PortfolioAnalysis = {
  total_value: number;
  monthly_sip: number;
  holding_count: number;
  plan: {
    monthly_budget: number;
    current_sip: number;
    extra_needed: number;
    items: { instrument: string; bucket: Bucket; monthly: number; reason: string }[];
    note: string;
  };
  risk_profile: RiskProfile;
  risk_profile_derived: boolean;
  allocation: { bucket: Bucket; label: string; value: number; percent: number; target_percent: number; drift: number; monthly_sip: number }[];
  by_type: { type: AssetType; label: string; value: number; percent: number }[];
  expected_return: number;
  target_return: number;
  volatility: number;
  diversification: number;
  largest_holding_percent: number;
  sip_rate: number;
  investment_score: number;
  score_components: { key: string; label: string; weight: number; score: number; points: number }[];
  tax: {
    section_80c: { limit: number; used: number; unused: number };
    section_80ccd_1b: { limit: number; used: number; unused: number };
    marginal_rate: number;
    potential_extra_saving: number;
    note: string;
  };
  retirement: {
    retirement_age: number;
    years_to_retire: number;
    annual_expenses_at_retirement: number;
    corpus_needed: number;
    projected_corpus: number;
    gap: number;
    readiness_percent: number;
    extra_monthly_sip_needed: number;
    assumptions: string;
  };
  rebalance: { bucket: Bucket; label: string; action: "reduce" | "add"; amount: number; drift: number }[];
  insights: Insight[];
  net_worth: number;
  disclaimer: string;
};

export type InvestmentsResponse = { user_id: string; investment_inputs: InvestmentInputs; analysis: PortfolioAnalysis; catalog: AssetInfo[] };
export type ProjectionPoint = { year: number; p10: number; median: number; p90: number; invested: number; expected: number };
export type ProjectionResponse = {
  monthly_sip: number; annual_return: number; volatility: number; years: number; step_up: number;
  points: ProjectionPoint[]; final: ProjectionPoint;
};

export type GoalMetric = "net_worth" | "savings_balance" | "portfolio" | "weight_kg" | "ap_hi" | "hba1c" | "blood_glucose_level";
export type GoalStatus = "achieved" | "achievable" | "stretch" | "unrealistic" | "too_fast";
export type Goal = {
  id: number;
  name: string;
  kind: "money" | "health";
  metric: GoalMetric;
  metric_label: string;
  unit: string;
  target_value: number;
  target_date: string;
  start_value: number;
  created_on: string;
  plan: {
    months_left: number;
    progress: number;
    expected_progress: number;
    current_value: number;
    achieved: boolean;
    status: GoalStatus;
    on_track: boolean;
    advice: string;
    required_monthly?: number;
    share_of_free_cash?: number | null;
    required_monthly_change?: number;
    safe_monthly_limit?: number;
    suggestion: { months: number; date: string; monthly?: number } | null;
    milestones: { month: number; date: string; target: number }[];
  };
};
export type NewGoal = { name: string; kind: "money" | "health"; metric: GoalMetric; target_value: number; target_date: string };

export type Habit = {
  key: string;
  label: string;
  domain: Twin;
  current: number;
  best: number;
  total: number;
  done_today: boolean;
  grid: { date: string; done: boolean }[];
  forms_after: number | null;
  formed: boolean;
  twin_effect: string | null;
};

export type Digest = {
  week: string;
  generated_on: string;
  headline: string;
  changes: { label: string; before: number; after: number; delta: number }[];
  dues: Due[];
  goals: { name: string; progress: number; status: GoalStatus; on_track: boolean }[];
  streaks: { label: string; current: number; best: number }[];
  action: { domain: Twin; score: number; text: string };
};

export type CascadeMetric = { label: string; before: number | null; after: number | null; unit: string; better: "higher" | "lower" };
export type CascadeResponse = {
  preset: string;
  label: string;
  money: { one_time: number; covered: number; out_of_pocket: number; income_lost: number; premium_before: number; premium_after: number };
  nodes: { id: string; domain: Twin | "event"; title: string; metrics: CascadeMetric[]; notes?: string[] }[];
  edges: { from: string; to: string; label: string }[];
  corpus_delta: number;
  disclaimer: string;
};

export type FuturePoint = {
  year: number; age: number; health_score: number; stability_score: number; insurance_score: number;
  cvd_risk: number; diabetes_risk: number | null; bmi: number; weight_kg: number; ap_hi: number;
  savings: number; portfolio: number; net_worth: number; real_net_worth: number; monthly_income: number;
};
export type FutureResponse = { horizons: number[]; current: FuturePoint[]; improved: FuturePoint[]; assumptions: string[]; improvements: string[] };

export type ModelCard = {
  model: string;
  trained_at: string;
  algorithm: string;
  features: string[];
  params?: Record<string, unknown>;
  test_size: number;
  positive_rate: number;
  metrics: { roc_auc: number; pr_auc: number; brier: number };
  calibration: { predicted: number; observed: number }[];
  cv_roc_auc?: number | null;
  accuracy?: number;
  f1?: number;
  dataset?: string;
  monotonic_constraints?: Record<string, number>;
  direction_violations?: Record<string, number>;
};

export type TextWhatIf = {
  text: string;
  changes: { domain: Twin; field: string; label: string; current: number; target: number; basis: string }[];
  overrides: { health: Record<string, number>; finance: Record<string, number>; insurance: Record<string, number> };
};

export type LifeEvent = {
  id: number;
  created_at: string;
  type: string;
  summary: string;
  domains: Twin[];
  log?: boolean;
  changes: { label: string; before: number | null; after: number | null }[];
  factor_impacts?: {
    domain: Twin;
    label: string;
    before: number | string | null;
    after: number | string | null;
    unit: string;
    delta: number | null;
    status: "changed" | "unchanged" | "unavailable";
  }[];
  health_impacts?: {
    label: string;
    before: number | null;
    after: number | null;
    note: string;
    weight_percent?: number;
    before_weighted_points?: number | null;
    after_weighted_points?: number | null;
  }[];
  commitment?: Commitment | null;
  alerts_generated?: number;
  snapshot_id: number | null;
  undone: boolean;
};

export type Scenario = {
  kind: string;
  verdict: string;
  headline: string;
  facts: string[];
  actions: string[];
  assumptions: string[];
  metrics: { label: string; before: string; after: string; better: boolean | null }[];
};

export type ChatThread = {
  thread_id: string;
  title: string;
  messages: number;
  updated_at: string;
  created_at?: string;
  domain?: Twin | null;
};

export type SavingsBand = { month: number; p10: number; median: number; p90: number };

export type SimulateRequest = {
  user_id: string;
  health?: Partial<Omit<HealthInputs, "gender">>;
  finance?: Partial<FinanceInputs>;
  insurance?: Partial<InsuranceInputs>;
  forecast_months?: number;
};

export type SimulateResponse = {
  user_id: string;
  changes: { health: Record<string, unknown>; finance: Record<string, unknown>; insurance: Record<string, unknown> };
  before: Profiles;
  after: Profiles;
  forecast: { months: number; before: SavingsBand[]; after: SavingsBand[] };
};

export type AdviceChange = {
  domain: Twin;
  field: string;
  label: string;
  current: number | string[];
  target: number | string[];
  basis: string;
};

export type AdviceSimulationResponse = {
  user_id: string;
  advice: string;
  changes: AdviceChange[];
  already_met: AdviceChange[];
  before: Profiles;
  after: Profiles;
  factor_impacts: NonNullable<LifeEvent["factor_impacts"]>;
};

export type WhatIfResponse = {
  user_id: string;
  purchase_cost: number;
  finance: FinanceProfile;
  affordable: boolean;
  affordability_score: number | null;
  impact_analysis: {
    new_dti_if_emi: number;
    new_dti_if_emi_24months: number;
    monthly_emi_12months: number;
    months_to_save: number | null;
    emergency_fund_impact: string;
    emergency_fund_months_after_purchase: number | null;
  };
  alternatives: { rank: number; strategy: string; detail: string; estimated_savings: number }[];
  disclaimer: string;
};

export type DocumentType = "auto" | "lab_report" | "insurance_policy" | "salary_slip";
export type DetectedDocumentType = "lab_report" | "insurance_policy" | "salary_slip" | "unknown";

export type SampleDocument = {
  key: string;
  doc_type: Exclude<DetectedDocumentType, "unknown">;
  title: string;
  filename: string;
  description: string;
};

export type ExtractedField = {
  domain: Twin;
  field: string;
  label: string;
  value: number | string | string[];
  current: number | string | string[] | null;
  unit: string;
  confidence: "high" | "medium" | "low";
  note: string;
  source_text: string;
};

export type DocumentExtractResponse = {
  filename: string;
  doc_type: DetectedDocumentType;
  summary: string;
  fields: ExtractedField[];
  extra_notes: string[];
  missing: string[];
  warnings: string[];
};

export type DocumentApplyResponse = {
  user_id: string;
  event: LifeEvent | null;
  snapshot: Snapshot | null;
};

export type RelationType = "self" | "spouse" | "parent" | "child" | "sibling" | "other";

export type HouseholdConfig = {
  name: string;
  floater_sum_insured: number;
  floater_annual_premium: number;
  floater_riders: string[];
};

export type HouseholdMember = {
  id: number | null;
  relation: RelationType;
  display_name: string;
  linked_user_id: string | null;
  is_linked: boolean;
  age: number | null;
  conditions: string[];
  income: number;
  fixed_expenses: number;
  variable_expenses: number;
  emis: number;
  savings_balance: number;
  investments_total: number;
  estimated_medical_cost: number;
  individual_sum_insured: number;
  life_cover: number;
  health_score: number | null;
  stability_score: number | null;
  recommended_riders: string[];
};

export type FamilyHistoryEntry = {
  condition: string;
  label: string;
  members: string[];
  risk_note?: string;
};

export type HouseholdAnalysis = {
  member_count: number;
  finance: {
    monthly_income: number;
    fixed_expenses: number;
    variable_expenses: number;
    monthly_expenses: number;
    monthly_emis: number;
    disposable_income: number;
    savings_balance: number;
    investments_total: number;
    net_worth: number;
    dti_ratio: number;
    savings_rate: number;
    emergency_fund_months: number | null;
    financial_stability_score: number;
  };
  insurance: {
    floater_sum_insured: number;
    floater_annual_premium: number;
    floater_riders: string[];
    individual_cover_sum: number;
    effective_cover: number;
    using_floater: boolean;
    estimated_future_cost: number;
    coverage_adequacy_ratio: number | null;
    premium_affordability_ratio: number;
    recommended_riders: string[];
    rider_gaps: string[];
    insurance_adequacy_score: number;
    life_cover_total: number;
    life_cover_recommended: number;
    life_cover_gap: number;
  };
  family_history: {
    genetic_conditions: FamilyHistoryEntry[];
    household_care_conditions: FamilyHistoryEntry[];
    observed_risk_signals?: { member: string; signal: string }[];
    flags: Record<string, boolean>;
    risk_summary: string;
  };
  insights: Insight[];
  members: HouseholdMember[];
  disclaimer: string;
};

export type HouseholdResponse = {
  user_id: string;
  household: HouseholdConfig;
  exists: boolean;
  analysis: HouseholdAnalysis;
  available_twins: string[];
};

export type NewHouseholdMember = {
  relation: RelationType;
  display_name: string;
  linked_user_id?: string | null;
  age?: number | null;
  conditions?: string[];
  monthly_income?: number;
  monthly_fixed_expenses?: number;
  monthly_variable_expenses?: number;
  monthly_emis?: number;
  savings_balance?: number;
};
