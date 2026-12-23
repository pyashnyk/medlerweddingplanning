import { isoToSerial } from "../dates";
import { newId } from "../ids";
import { money } from "../money";
import { LOG_TAB, logOp, oneAtATime, type SaveResult } from "../sheet/safe-save";
import { rowValues, type SheetGateway } from "../sheet/types";
import {
  BUDGET_TAB,
  isBudgetSetUp,
  PAYMENT_HEADERS,
  PAYMENT_TAB,
  readBudget,
  VENDOR_TAB,
  type PaymentType,
} from "./model";
import { paymentRow } from "./setup";

export type NewPayment = {
  lineId: string;
  type: PaymentType;
  amount: number;
  status: "Due" | "Paid";
  due: string | null;
  paidOn: string | null;
  notes: string;
  /** When paying a final bill: the amount on screen. Stops a bill being recorded twice. */
  expectFinalBill?: number;
};

export function addPayment(gateway: SheetGateway, p: NewPayment, today: string, who: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    const stop = (message: string): SaveResult => ({ ok: false, reason: "blocked", message });
    const tabs = await gateway.read([BUDGET_TAB, VENDOR_TAB, PAYMENT_TAB, LOG_TAB]);
    if (!isBudgetSetUp(tabs) || !tabs.has(LOG_TAB)) return stop("The budget needs setup first.");
    const line = readBudget(tabs, today).lines.find((l) => l.id === p.lineId);
    if (!line) return stop("That category is no longer in the sheet. Reload and try again.");
    if (p.expectFinalBill !== undefined && p.expectFinalBill !== line.finalBill) {
      return stop(
        `The final bill for ${line.name} is now ${money(line.finalBill)}, because something changed. Nothing was saved.`,
      );
    }
    const id = newId("P");
    const day = (iso: string | null) => (iso ? ({ num: isoToSerial(iso), format: "date" } as const) : "");
    const cells = paymentRow({ ...p, id, item: line.name, due: day(p.due), paidOn: day(p.paidOn) });
    await gateway.apply([
      {
        kind: "append",
        tab: PAYMENT_TAB,
        values: rowValues(
          tabs.get(PAYMENT_TAB)!,
          Object.fromEntries(PAYMENT_HEADERS.map((h, i) => [h, cells[i]!])),
        ),
      },
      logOp(who, PAYMENT_TAB, id, "New payment", "", `${line.name}: ${p.type} ${money(p.amount)}, ${p.status}`),
    ]);
    return { ok: true };
  });
}
