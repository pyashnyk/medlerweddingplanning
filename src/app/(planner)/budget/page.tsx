import Link from "next/link";
import { BudgetView } from "@/components/budget/BudgetView";
import { ReadFailed } from "@/components/ReadFailed";
import { requireViewer } from "@/lib/access";
import { BUDGET_TAB, isBudgetSetUp, PAYMENT_TAB, readBudget, VENDOR_TAB } from "@/lib/budget/model";
import { today } from "@/lib/dates";
import { explainReadError } from "@/lib/read-error";
import type { Tab } from "@/lib/sheet/types";
import { getGateway } from "@/lib/store";

export const metadata = { title: "Budget" };

export default async function BudgetPage() {
  await requireViewer();
  let tabs: Map<string, Tab>;
  try {
    tabs = await (await getGateway()).read([BUDGET_TAB, VENDOR_TAB, PAYMENT_TAB]);
  } catch (error) {
    return <ReadFailed message={explainReadError(error)} />;
  }
  if (!isBudgetSetUp(tabs)) {
    return (
      <div className="max-w-xl">
        <h1 className="font-display text-4xl font-semibold text-emerald">Your budget needs a quick setup</h1>
        <p className="mt-3">
          The site adds a Payments tab and links each vendor to a budget category. You&apos;ll see every change before
          it&apos;s made.
        </p>
        <Link href="/budget/setup" className="btn btn-primary mt-6">
          Review budget setup
        </Link>
      </div>
    );
  }
  return <BudgetView data={readBudget(tabs, today())} />;
}
