import { createHash } from "node:crypto";
import { newId } from "../ids";
import { cents } from "../money";
import { placeColumns } from "../sheet/columns";
import { LOG_HEADERS, LOG_TAB, logOp, oneAtATime, type SaveResult } from "../sheet/safe-save";
import { cellAt, columnOf, type CellInput, type Op, type SheetGateway, type Tab } from "../sheet/types";
import {
  amountOf,
  BUDGET_ID,
  BUDGET_TAB,
  FINAL_DUE,
  lineRows,
  NO_LINE,
  PAYMENT_HEADERS,
  PAYMENT_TAB,
  str,
  VENDOR_TAB,
  type PaymentType,
  type Status,
} from "./model";

export const BUDGET_SETUP_TABS = [BUDGET_TAB, VENDOR_TAB, PAYMENT_TAB, LOG_TAB];
const OWN = ["Item", "Budget", "Quoted Cost", "Deposit Amount", "Amount Paid to Date"];

type Import = { type: PaymentType; amount: number; status: Status };
export type NewLine = {
  row: number;
  name: string;
  payments: Import[];
  /** Set when "paid" comes from a formula, so only you know if money really went out. */
  confirmPaid: number | null;
};
export type VendorLink = { row: number; vendor: string; category: string; kind: "exact" | "likely" | "none"; lineRow: number | null };
export type BudgetPlan = {
  problems: string[];
  newTabs: string[];
  newColumns: string[];
  newLines: NewLine[];
  links: VendorLink[];
  lines: { row: number; name: string }[];
  fingerprint: string;
  done: boolean;
};

const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 2 && !["and", "the", "day", "wedding"].includes(w));

/** Turns the deposit and paid columns into individual payments. */
export function importPayments(deposit: number, paid: number, cost: number | null): Import[] {
  const out: Import[] = [];
  const add = (type: PaymentType, amount: number, status: Status) => {
    if (cents(amount) > 0) out.push({ type, amount: cents(amount), status });
  };
  if (paid > 0 && deposit > 0 && paid >= deposit) {
    add(cost !== null && deposit >= cost ? "Final bill" : "Deposit", deposit, "Paid");
    add("Payment", paid - deposit, "Paid");
  } else {
    add("Payment", paid, "Paid");
    add("Deposit", deposit - paid, "Due");
  }
  return out;
}

export function planBudget(tabs: Map<string, Tab>): BudgetPlan {
  const b = tabs.get(BUDGET_TAB);
  const v = tabs.get(VENDOR_TAB);
  const problems: string[] = [];
  if (!b) problems.push(`There is no "${BUDGET_TAB}" tab.`);
  if (!v) problems.push(`There is no "${VENDOR_TAB}" tab.`);
  for (const c of b ? OWN : []) if (columnOf(b!, c) < 0) problems.push(`"${BUDGET_TAB}" has no "${c}" column.`);
  for (const c of v ? ["Vendor", "Category"] : []) {
    if (columnOf(v!, c) < 0) problems.push(`"${VENDOR_TAB}" has no "${c}" column.`);
  }
  const payments = tabs.get(PAYMENT_TAB);
  if (payments && PAYMENT_HEADERS.some((h) => columnOf(payments, h) < 0)) {
    problems.push(`The "${PAYMENT_TAB}" tab doesn't have the site's columns. Rename it, or restore its headers.`);
  }
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([b?.cells, v?.cells]))
    .digest("hex");
  const plan: BudgetPlan = {
    problems,
    newTabs: [],
    newColumns: [],
    newLines: [],
    links: [],
    lines: [],
    fingerprint,
    done: false,
  };
  if (problems.length) return plan;

  for (const row of lineRows(b!)) {
    const name = str(b!, row, "Item");
    plan.lines.push({ row, name });
    if (str(b!, row, BUDGET_ID)) continue;
    const at = (h: string) => cellAt(b!, row, columnOf(b!, h));
    const paidCell = at("Amount Paid to Date");
    const paid = amountOf(paidCell) ?? 0;
    plan.newLines.push({
      row,
      name,
      payments: importPayments(amountOf(at("Deposit Amount")) ?? 0, paid, amountOf(at("Quoted Cost"))),
      confirmPaid: paidCell.formula && paid > 0 ? paid : null,
    });
  }

  for (let row = 1; row < v!.cells.length; row++) {
    const vendor = str(v!, row, "Vendor");
    if (!vendor || str(v!, row, BUDGET_ID)) continue;
    const category = str(v!, row, "Category");
    const exact = plan.lines.find((l) => l.name.toLowerCase() === category.toLowerCase());
    const mine = words(category);
    const likely = plan.lines
      .map((l) => ({ l, score: words(l.name).filter((w) => mine.includes(w)).length }))
      .sort((x, y) => y.score - x.score)[0];
    plan.links.push({
      row,
      vendor,
      category,
      kind: exact ? "exact" : likely?.score ? "likely" : "none",
      lineRow: exact?.row ?? (likely?.score ? likely.l.row : null),
    });
  }

  plan.newTabs = [PAYMENT_TAB, LOG_TAB].filter((t) => !tabs.has(t));
  plan.newColumns = [
    ...[FINAL_DUE, BUDGET_ID].filter((c) => columnOf(b!, c) < 0).map((c) => `${BUDGET_TAB}: ${c}`),
    ...(columnOf(v!, BUDGET_ID) < 0 ? [`${VENDOR_TAB}: ${BUDGET_ID}`] : []),
  ];
  plan.done = !plan.newTabs.length && !plan.newColumns.length && !plan.newLines.length && !plan.links.length;
  return plan;
}

export type BudgetChoices = {
  /** Budget row to whether its formula-based deposit was really paid. */
  paid: Record<number, boolean>;
  /** Vendor row to budget row, or null for no budget line. */
  links: Record<number, number | null>;
};

export function paymentRow(p: {
  id: string;
  lineId: string;
  item: string;
  type: PaymentType;
  amount: number;
  status: Status;
  due?: CellInput;
  paidOn?: CellInput;
  notes?: string;
}): CellInput[] {
  return [
    p.id,
    p.lineId,
    p.item,
    p.type,
    { num: p.amount, format: "money" },
    p.status,
    p.due ?? "",
    p.paidOn ?? "",
    p.notes ?? "",
  ];
}

export function applyBudgetSetup(
  gateway: SheetGateway,
  choices: BudgetChoices,
  fingerprint: string,
  who: string,
): Promise<SaveResult> {
  return oneAtATime(async () => {
    const stop = (message: string): SaveResult => ({ ok: false, reason: "blocked", message });
    const tabs = await gateway.read(BUDGET_SETUP_TABS);
    const plan = planBudget(tabs);
    if (plan.problems.length) return stop(plan.problems.join(" "));
    if (plan.fingerprint !== fingerprint) {
      return stop("The sheet changed while you were reviewing. Nothing was saved. Reload and check again.");
    }
    const b = tabs.get(BUDGET_TAB)!;
    const v = tabs.get(VENDOR_TAB)!;
    const ops: Op[] = [];
    if (!tabs.has(LOG_TAB)) ops.push({ kind: "addTab", tab: LOG_TAB, headers: LOG_HEADERS });
    if (!tabs.has(PAYMENT_TAB)) ops.push({ kind: "addTab", tab: PAYMENT_TAB, headers: PAYMENT_HEADERS });
    const bc = placeColumns(ops, b, [FINAL_DUE, BUDGET_ID]);
    const vc = placeColumns(ops, v, [BUDGET_ID]);

    const ids = new Map(plan.lines.map((l) => [l.row, str(b, l.row, BUDGET_ID) || newId("B")]));
    const isFree = (tab: Tab, row: number, col: number) => {
      const c = cellAt(tab, row, col);
      return !c.formula && !c.value.trim();
    };
    const header = tabs.get(PAYMENT_TAB)?.cells[0]?.map((c) => c.value.trim()) ?? PAYMENT_HEADERS;
    let imported = 0;
    for (const line of plan.newLines) {
      if (!isFree(b, line.row, bc[BUDGET_ID]!)) return stop(`The Budget ID cell for ${line.name} isn't empty.`);
      ops.push({ kind: "set", tab: BUDGET_TAB, row: line.row, col: bc[BUDGET_ID]!, value: ids.get(line.row)! });
      if (line.confirmPaid !== null && typeof choices.paid[line.row] !== "boolean") {
        return stop(`Say whether the ${line.name} deposit has been paid.`);
      }
      const unpaid = line.confirmPaid !== null && !choices.paid[line.row];
      for (const p of line.payments) {
        imported++;
        const cells = paymentRow({
          id: newId("P"),
          lineId: ids.get(line.row)!,
          item: line.name,
          ...p,
          status: unpaid ? "Due" : p.status,
          notes: "From your Budget tab",
        });
        ops.push({
          kind: "append",
          tab: PAYMENT_TAB,
          values: header.map((h) => cells[PAYMENT_HEADERS.indexOf(h)] ?? ""),
        });
      }
    }
    for (const link of plan.links) {
      if (!isFree(v, link.row, vc[BUDGET_ID]!)) return stop(`The Budget ID cell for ${link.vendor} isn't empty.`);
      const row = link.kind === "exact" ? link.lineRow : choices.links[link.row];
      if (row === undefined) return stop(`Choose a budget category for ${link.vendor}.`);
      const id = row === null ? NO_LINE : ids.get(row);
      if (!id) return stop(`Unknown budget category for ${link.vendor}.`);
      ops.push({ kind: "set", tab: VENDOR_TAB, row: link.row, col: vc[BUDGET_ID]!, value: id });
    }
    ops.push(
      logOp(who, BUDGET_TAB, "", "Setup", "", `Added IDs for ${plan.newLines.length} categories, ${imported} payments`),
    );
    await gateway.apply(ops);
    return planBudget(await gateway.read(BUDGET_SETUP_TABS)).done
      ? { ok: true }
      : { ok: true, warning: "The sheet was edited during setup, so some rows still need linking. Run setup again." };
  });
}
