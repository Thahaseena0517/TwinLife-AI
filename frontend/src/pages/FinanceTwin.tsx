import { Lock, Wallet } from "lucide-react";
import { FinancePanelBody } from "../components/dashboard/FinancePanel";
import { Panel } from "../components/dashboard/Panel";
import { LifeEventsPanel } from "../components/history/LifeEventsPanel";
import { DuesPanel } from "../components/twin/DuesPanel";
import { TwinPage } from "../components/twin/TwinPage";
import { ScoreRing } from "../components/ui/ScoreRing";

export function FinanceTwin() {
  return (
    <TwinPage domain="finance" intro="Cash flow, savings, loans, money you owe or lent, subscriptions and every payment due.">
      {({ userId, snapshot, inputs }) => {
        const f = snapshot.finance;
        const fi = inputs?.finance_inputs;
        return (
          <>
            <Panel title="Financial stability" icon={Wallet} accent="text-finance" subtitle="DTI, savings rate and emergency fund">
              <div className="flex flex-col items-center gap-4">
                <ScoreRing value={f.financial_stability_score} label="Stability" color="#D4AF37" />
                {fi && (
                  <p className="text-center text-xs text-taupe">
                    EMIs ₹{fi.emis.toLocaleString("en-IN")}/mo · fixed ₹{fi.fixed_expenses.toLocaleString("en-IN")} · variable ₹
                    {fi.variable_expenses.toLocaleString("en-IN")}
                  </p>
                )}
              </div>
            </Panel>
            <DuesPanel userId={userId} domain="finance" title="Commitments & dues" />
            <Panel title="Cash flow" icon={Lock} accent="text-finance" className="lg:col-span-2">
              <FinancePanelBody finance={f} />
            </Panel>
            <LifeEventsPanel userId={userId} lockTo="finance" className="lg:col-span-2" />
          </>
        );
      }}
    </TwinPage>
  );
}
