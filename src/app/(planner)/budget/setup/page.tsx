import { BudgetSetupReview } from "@/components/budget/BudgetSetupReview";
import { ReadFailed } from "@/components/ReadFailed";
import { requireViewer } from "@/lib/access";
import { BUDGET_SETUP_TABS, planBudget, type BudgetPlan } from "@/lib/budget/setup";
import { explainReadError } from "@/lib/read-error";
import { getGateway } from "@/lib/store";

export const metadata = { title: "Budget setup" };

export default async function BudgetSetupPage() {
  await requireViewer();
  let plan: BudgetPlan;
  try {
    plan = planBudget(await (await getGateway()).read(BUDGET_SETUP_TABS));
  } catch (error) {
    return <ReadFailed message={explainReadError(error)} />;
  }
  return <BudgetSetupReview key={plan.fingerprint} plan={plan} />;
}
