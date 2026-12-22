import type { InvestmentInputs, OnboardPayload } from "./types";

export type Persona = { key: string; name: string; tagline: string; payload: OnboardPayload; investments?: InvestmentInputs };

const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

// Synthetic demo people only; no real personal data. Each one lights up a different part of the app.
export const PERSONAS: Persona[] = [
  {
    key: "overall",
    name: "Ananya, 32 · All-round",
    tagline: "Every feature: health, money, policies, portfolio",
    payload: {
      user_id: "demo-ananya",
      health_inputs: {
        age: 32, gender: "female", height_cm: 162, weight_kg: 63, ap_hi: 124, ap_lo: 80,
        cholesterol: 1, gluc: 1, smoke: 0, alco: 1, active: 1, blood_glucose_level: 96, conditions: [],
      },
      finance_inputs: {
        income: 120_000, fixed_expenses: 30_000, variable_expenses: 28_000, emis: 15_000, savings_balance: 260_000,
      },
      insurance_inputs: {
        sum_insured: 500_000, annual_premium: 12_000, existing_riders: ["Personal Accident Rider"],
        policies: [
          { type: "life", name: "Term plan", cover: 5_000_000, premium: 9_000, renewal_date: daysFromNow(140), renewal_confirmed: true },
          { type: "vehicle", name: "Scooter insurance", cover: 60_000, premium: 2_400, renewal_date: daysFromNow(20), renewal_confirmed: true },
        ],
      },
    },
    investments: {
      risk_profile: null,
      retirement_age: 58,
      holdings: [
        { type: "index_fund", name: "Nifty 50 index", value: 150_000, monthly_sip: 6_000 },
        { type: "epf", name: "EPF", value: 220_000, monthly_sip: 3_600 },
        { type: "debt_mf", name: "Liquid fund", value: 80_000, monthly_sip: 0 },
      ],
    },
  },
  {
    key: "health",
    name: "Rahul, 56 · Health",
    tagline: "Diabetic, hypertensive smoker: heart & diabetes risk, SHAP",
    payload: {
      user_id: "demo-rahul",
      health_inputs: {
        age: 56, gender: "male", height_cm: 172, weight_kg: 94, ap_hi: 156, ap_lo: 98,
        cholesterol: 3, gluc: 3, smoke: 1, alco: 1, active: 0, blood_glucose_level: 148,
        conditions: ["hypertension", "diabetes"],
      },
      finance_inputs: {
        income: 140_000, fixed_expenses: 40_000, variable_expenses: 30_000, emis: 15_000, savings_balance: 600_000,
      },
      insurance_inputs: { sum_insured: 500_000, annual_premium: 38_000, existing_riders: [] },
    },
  },
  {
    key: "finance",
    name: "Meera, 45 · Finance",
    tagline: "Heavy EMIs, thin savings, high spending",
    payload: {
      user_id: "demo-meera",
      health_inputs: {
        age: 45, gender: "female", height_cm: 158, weight_kg: 66, ap_hi: 122, ap_lo: 80,
        cholesterol: 1, gluc: 2, smoke: 0, alco: 0, active: 1, blood_glucose_level: 104, conditions: [],
      },
      finance_inputs: {
        income: 85_000, fixed_expenses: 30_000, variable_expenses: 26_000, emis: 34_000, savings_balance: 40_000,
      },
      insurance_inputs: { sum_insured: 500_000, annual_premium: 14_000, existing_riders: ["Hospital Cash Rider"] },
    },
  },
  {
    key: "insurance",
    name: "Vikram, 41 · Insurance",
    tagline: "Low cover, rider gaps, expiring & lapsed policies",
    payload: {
      user_id: "demo-vikram",
      health_inputs: {
        age: 41, gender: "male", height_cm: 175, weight_kg: 84, ap_hi: 134, ap_lo: 86,
        cholesterol: 2, gluc: 2, smoke: 0, alco: 1, active: 0, blood_glucose_level: 110, conditions: [],
      },
      finance_inputs: {
        income: 160_000, fixed_expenses: 45_000, variable_expenses: 35_000, emis: 20_000, savings_balance: 500_000,
      },
      insurance_inputs: {
        sum_insured: 300_000, annual_premium: 11_000, existing_riders: [],
        policies: [
          { type: "vehicle", name: "Car insurance", cover: 650_000, premium: 18_000, renewal_date: daysFromNow(9), renewal_confirmed: true },
          { type: "life", name: "Term plan", cover: 2_500_000, premium: 8_500, renewal_date: daysFromNow(200), renewal_confirmed: true },
          { type: "home", name: "Home contents", cover: 1_000_000, premium: 3_200, renewal_date: daysFromNow(-15), renewal_confirmed: true },
          { type: "travel", name: "Travel cover", cover: 0, premium: 0, renewal_date: null },
          { type: "gadget", name: "Phone protection", cover: 80_000, premium: 2_000, renewal_date: daysFromNow(45), renewal_confirmed: false },
        ],
      },
    },
  },
  {
    key: "investor",
    name: "Neha, 45 · Investments",
    tagline: "Mixed portfolio, SIPs, tax room & retirement gap",
    payload: {
      user_id: "demo-neha",
      health_inputs: {
        age: 45, gender: "female", height_cm: 158, weight_kg: 72, ap_hi: 128, ap_lo: 82,
        cholesterol: 2, gluc: 2, smoke: 1, alco: 1, active: 0, blood_glucose_level: 112,
      },
      finance_inputs: {
        income: 85_000, fixed_expenses: 32_000, variable_expenses: 30_000, emis: 12_000, savings_balance: 120_000,
      },
      insurance_inputs: { sum_insured: 300_000, annual_premium: 14_000, existing_riders: [] },
    },
    investments: {
      risk_profile: null,
      retirement_age: 60,
      holdings: [
        { type: "index_fund", name: "Nifty 50 index", value: 350_000, monthly_sip: 8_000 },
        { type: "elss", name: "ELSS tax saver", value: 120_000, monthly_sip: 3_000 },
        { type: "ppf", name: "PPF", value: 280_000, monthly_sip: 5_000 },
        { type: "fd", name: "Bank FD", value: 400_000, monthly_sip: 0 },
        { type: "gold", name: "SGB 2029", value: 90_000, monthly_sip: 0 },
        { type: "crypto", name: "BTC", value: 60_000, monthly_sip: 0 },
      ],
    },
  },
];

export const DEFAULT_PAYLOAD: OnboardPayload = structuredClone(PERSONAS[0].payload);
