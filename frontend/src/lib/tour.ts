import { useSyncExternalStore } from "react";

export type TourStep = { path: string; title: string; body: string };

export const TOUR: TourStep[] = [
  { path: "/", title: "Meet TwinLife AI", body: "One agentic digital twin that unifies a person's health, money, insurance and investments, and explains every number it produces." },
  { path: "/onboard", title: "Calibrate the twin", body: "A 4-step calibration with a live readout. Five demo personas each showcase one area: All-round, Health, Finance, Insurance and Investments." },
  { path: "/dashboard", title: "The command dashboard", body: "Health, financial stability and insurance scores at a glance, with cardiovascular and diabetes model estimates explained by SHAP." },
  { path: "/twin/health", title: "Health Twin", body: "Conditions, habits, heart and diabetes risk with the factors behind them, and a health timeline. The gold chat button opens a health-only advisor." },
  { path: "/twin/finance", title: "Financial Twin", body: "Cash flow, debt load, emergency fund, dues and a finance timeline with active subscriptions. Investments add up to +10 stability points." },
  { path: "/twin/insurance", title: "Insurance Twin", body: "Health cover vs projected medical cost, rider gaps, every other policy and upcoming or lapsed renewals." },
  { path: "/investments", title: "Investments", body: "Portfolio score, a monthly investment plan, allocation vs target, a Monte Carlo wealth projection, tax room and retirement readiness." },
  { path: "/goals", title: "Goals & Habits", body: "Money and health goals are reverse-planned into monthly targets. Daily habit streaks update the twin once a habit is formed." },
  { path: "/future", title: "Future You", body: "Press play to age the twin 20 years and compare 'carry on as now' with 'follow the advice' across all three scores." },
  { path: "/simulate", title: "What-If Lab", body: "Move a slider and the twin re-runs the models, formulas and a Monte Carlo savings forecast. Advisor answers can open here pre-filled." },
  { path: "/chat", title: "AI Advisor", body: "Answers like a physician, a SEBI-registered adviser or an insurance adviser, grounded in your data and cited guidelines. Tell it what changed and the twin updates." },
  { path: "/history", title: "Time Machine", body: "Every assessment is a snapshot. Scrub through them or generate a demo journey to watch the twin evolve." },
  { path: "/alerts", title: "Alerts & weekly digest", body: "A watchdog flags score drops, dues and renewals, and a weekly digest sums up changes, goals, streaks and one action to take." },
];

let state = { active: false, step: 0 };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const tour = {
  start() {
    state = { active: true, step: 0 };
    emit();
  },
  stop() {
    state = { ...state, active: false };
    emit();
  },
  go(step: number) {
    state = { active: true, step: Math.max(0, Math.min(TOUR.length - 1, step)) };
    emit();
  },
};

export function useTour() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
