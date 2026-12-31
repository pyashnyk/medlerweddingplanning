import { addDays, readDay } from "../dates";
import { cents, parseMoney } from "../money";
import { cellAt, columnOf, exact, type Cell, type Tab } from "../sheet/types";

export const BUDGET_TAB = "Budget";
export const VENDOR_TAB = "Booked Vendors";
export const PAYMENT_TAB = "Payments";
export const BUDGET_ID = "Budget ID";
/** Marks a vendor you've said has no budget line, so setup doesn't ask again. */
export const NO_LINE = "None";
/** Optional column that sorts items into Wedding, Bride Only and so on. */
export const COST_CATEGORY = "Cost Category";
/** The only cost category counted in the headline totals. */
export const MAIN_CATEGORY = "Wedding";
export const FINAL_DUE = "When is the final payment due?";
export const PAYMENT_HEADERS = [
  "Payment ID",
  "Budget ID",
  "Item",
  "Type",
  "Amount",
  "Status",
  "Due Date",
  "Paid Date",
  "Notes",
];
export const PAYMENT_TYPES = ["Deposit", "Payment", "Final bill"] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];
export const STATUSES = ["Due", "Paid", "Removed"] as const;
export type Status = (typeof STATUSES)[number];
export const UPCOMING_DAYS = 30;

/** Editable amounts and dates on a budget line, and the column each lives in. */
export const LINE_COLUMNS = {
  estimated: "Budget",
  quoted: "Quoted Cost",
  sheetPaid: "Amount Paid to Date",
  finalDue: FINAL_DUE,
} as const;
export type LineField = keyof typeof LINE_COLUMNS;

/** `exact` is sent back with an edit, to detect newer changes. */
export type Slot<T> = { value: T | null; exact: string; formula: boolean };

export type Payment = {
  id: string;
  lineId: string;
  type: string;
  amount: Slot<number>;
  status: Status;
  statusExact: string;
  due: Slot<string>;
  paidOn: Slot<string>;
  notes: string;
};

export type Line = {
  id: string;
  name: string;
  /** From "Cost Category". Empty when it isn't filled in. */
  category: string;
  vendors: string[];
  /** From "Booked" on the vendor. Without a vendor, a quote or a payment counts as booked. */
  booked: boolean;
  estimated: Slot<number>;
  quoted: Slot<number>;
  sheetPaid: Slot<number>;
  finalDue: Slot<string>;
  /** The quote, or your estimate until there is one. */
  cost: number;
  /** Total of payments marked paid. */
  paid: number;
  remaining: number;
  /** What's left after the payments already scheduled. */
  finalBill: number;
  payments: Payment[];
};

export type Due = {
  key: string;
  lineId: string;
  name: string;
  vendors: string[];
  type: string;
  amount: number;
  due: string | null;
  when: "overdue" | "upcoming" | "later" | "undated";
  /** True when the amount rests on your budget because there's no quote. */
  tentative: boolean;
  /** Missing for a final bill, which is worked out rather than stored. */
  payment?: Payment;
};

export type Totals = {
  estimated: number;
  /** Always `quoted` plus `tentative`. */
  cost: number;
  /** Cost of items with a quote. */
  quoted: number;
  /** Your budget for items without a quote yet. */
  tentative: number;
  paid: number;
  remaining: number;
  /** How many items have no quote. */
  unquoted: number;
};

export type BudgetData = {
  lines: Line[];
  dues: Due[];
  /** Wedding items only, or everything when the sheet has no cost categories. */
  totals: Totals;
  categorized: boolean;
  issues: string[];
  today: string;
};

const cell = (tab: Tab, row: number, header: string): Cell => {
  const col = columnOf(tab, header);
  return col < 0 ? { value: "" } : cellAt(tab, row, col);
};
export const str = (tab: Tab, row: number, header: string) => cell(tab, row, header).value.trim();
export const amountOf = (c: Cell): number | null => c.num ?? parseMoney(c.value);

const moneySlot = (c: Cell): Slot<number> => ({ value: amountOf(c), exact: exact(c), formula: Boolean(c.formula) });
const daySlot = (c: Cell): Slot<string> => ({ value: readDay(c), exact: exact(c), formula: Boolean(c.formula) });

/** Matches "Total" and labelled totals such as "Total - Wedding Only". */
export const isTotalRow = (name: string) => /^(grand |sub)?totals?\s*($|[:(\-\u2013\u2014])/i.test(name.trim());

/** Rows of the Budget tab that are real budget lines. */
export const lineRows = (tab: Tab): number[] =>
  tab.cells.flatMap((_, r) => {
    const name = r > 0 ? str(tab, r, "Item") : "";
    return name && !isTotalRow(name) ? [r] : [];
  });

export function isBudgetSetUp(tabs: Map<string, Tab>): boolean {
  const b = tabs.get(BUDGET_TAB);
  const v = tabs.get(VENDOR_TAB);
  const p = tabs.get(PAYMENT_TAB);
  return Boolean(
    b &&
      v &&
      p &&
      columnOf(b, BUDGET_ID) >= 0 &&
      columnOf(b, FINAL_DUE) >= 0 &&
      columnOf(v, BUDGET_ID) >= 0 &&
      PAYMENT_HEADERS.every((h) => columnOf(p, h) >= 0),
  );
}

const isMain = (l: Line) => l.category.toLowerCase() === MAIN_CATEGORY.toLowerCase();

export function totalsOf(lines: Line[]): Totals {
  const total = (f: (l: Line) => number) => cents(lines.reduce((t, l) => t + f(l), 0));
  return {
    estimated: total((l) => l.estimated.value ?? 0),
    cost: total((l) => l.cost),
    quoted: total((l) => l.quoted.value ?? 0),
    tentative: total((l) => (l.quoted.value === null ? l.cost : 0)),
    paid: total((l) => l.paid),
    remaining: total((l) => Math.max(0, l.remaining)),
    unquoted: lines.filter((l) => l.quoted.value === null).length,
  };
}

/** Wedding first, then the sheet's own order, with uncategorized items last. */
export function byCategory(lines: Line[]): { name: string; lines: Line[] }[] {
  const groups = new Map<string, { name: string; lines: Line[] }>();
  for (const l of lines) {
    const key = l.category.toLowerCase();
    const group = groups.get(key) ?? { name: l.category, lines: [] };
    group.lines.push(l);
    groups.set(key, group);
  }
  const rank = (g: { name: string; lines: Line[] }) => (!g.name ? 2 : isMain(g.lines[0]!) ? 0 : 1);
  return [...groups.values()].sort((a, b) => rank(a) - rank(b));
}

/** Keeps the sheet's order, with anything not booked yet at the end. */
export const bookedFirst = (lines: Line[]) => [...lines].sort((a, b) => Number(b.booked) - Number(a.booked));

export function readBudget(tabs: Map<string, Tab>, today: string): BudgetData {
  const b = tabs.get(BUDGET_TAB)!;
  const v = tabs.get(VENDOR_TAB)!;
  const p = tabs.get(PAYMENT_TAB)!;
  const issues: string[] = [];
  const categorized = columnOf(b, COST_CATEGORY) >= 0;

  const lines: Line[] = [];
  const byId = new Map<string, Line>();
  for (const r of lineRows(b)) {
    const name = str(b, r, "Item");
    const id = str(b, r, BUDGET_ID);
    if (!id) {
      issues.push(`"${name}" is new in the Budget tab and isn't counted below. Run setup to include it.`);
      continue;
    }
    if (byId.has(id)) {
      issues.push(`"${name}" has the same Budget ID as "${byId.get(id)!.name}". Clear the copied ID, then run setup.`);
      continue;
    }
    const line: Line = {
      id,
      name,
      category: str(b, r, COST_CATEGORY),
      vendors: [],
      booked: false,
      estimated: moneySlot(cell(b, r, "Budget")),
      quoted: moneySlot(cell(b, r, "Quoted Cost")),
      sheetPaid: moneySlot(cell(b, r, "Amount Paid to Date")),
      finalDue: daySlot(cell(b, r, FINAL_DUE)),
      cost: 0,
      paid: 0,
      remaining: 0,
      finalBill: 0,
      payments: [],
    };
    if (categorized && !line.category) {
      issues.push(`${name} has no ${COST_CATEGORY}, so it isn't in the totals at the top.`);
    }
    for (const [label, slot] of [
      ["Budget", line.estimated],
      ["Quoted Cost", line.quoted],
    ] as const) {
      if (slot.exact && slot.value === null) issues.push(`${name}: "${slot.exact}" in ${label} isn't an amount.`);
    }
    if (line.finalDue.exact && !line.finalDue.value) {
      issues.push(`${name}: the final due date "${line.finalDue.exact}" needs a full date, such as 5/1/2027.`);
    }
    byId.set(id, line);
    lines.push(line);
  }

  const answers = new Map<string, string[]>();
  for (let r = 1; r < v.cells.length; r++) {
    const vendor = str(v, r, "Vendor");
    const link = str(v, r, BUDGET_ID);
    if (!vendor || link === NO_LINE) continue;
    const line = byId.get(link);
    if (line) {
      line.vendors.push(vendor);
      const answer = str(v, r, "Booked");
      if (answer) answers.set(link, [...(answers.get(link) ?? []), answer]);
    } else issues.push(`The vendor "${vendor}" isn't linked to a budget item. Run setup to link it.`);
  }

  const seen = new Set<string>();
  for (let r = 1; r < p.cells.length; r++) {
    const id = str(p, r, "Payment ID");
    const item = str(p, r, "Item");
    const amount = moneySlot(cell(p, r, "Amount"));
    if (!id && !item && !amount.exact) continue;
    const status = STATUSES.find((s) => s.toLowerCase() === str(p, r, "Status").toLowerCase());
    if (status === "Removed") continue;
    const line = byId.get(str(p, r, "Budget ID"));
    const where = `Payments row ${r + 1} (${item || "no item"})`;
    if (!id || seen.has(id)) issues.push(`${where} has ${id ? "a repeated" : "no"} Payment ID, so it isn't counted.`);
    else if (!line) issues.push(`${where} isn't linked to a budget item, so it isn't counted.`);
    else if (amount.value === null) issues.push(`${where} has no valid amount, so it isn't counted.`);
    else if (!status) issues.push(`${where} needs a Status of Due or Paid, so it isn't counted.`);
    else {
      seen.add(id);
      const due = daySlot(cell(p, r, "Due Date"));
      if (due.exact && !due.value) issues.push(`${where}: "${due.exact}" isn't a full date.`);
      line.payments.push({
        id,
        lineId: line.id,
        type: str(p, r, "Type") || "Payment",
        amount,
        status,
        statusExact: cell(p, r, "Status").value,
        due,
        paidOn: daySlot(cell(p, r, "Paid Date")),
        notes: cell(p, r, "Notes").value,
      });
    }
  }

  const soon = addDays(today, UPCOMING_DAYS);
  const when = (due: string | null): Due["when"] =>
    !due ? "undated" : due < today ? "overdue" : due <= soon ? "upcoming" : "later";
  const dues: Due[] = [];
  for (const line of lines) {
    const sum = (s: Status) =>
      cents(line.payments.filter((x) => x.status === s).reduce((t, x) => t + x.amount.value!, 0));
    line.cost = line.quoted.value ?? line.estimated.value ?? 0;
    line.paid = sum("Paid");
    line.remaining = cents(line.cost - line.paid);
    const said = answers.get(line.id);
    line.booked = said ? said.some((a) => /^(y|yes|true)$/i.test(a)) : Boolean(line.quoted.value) || line.paid > 0;
    line.finalBill = Math.max(0, cents(line.remaining - sum("Due")));
    const base = { lineId: line.id, name: line.name, vendors: line.vendors };
    for (const x of line.payments) {
      if (x.status !== "Due") continue;
      dues.push({ ...base, key: x.id, type: x.type, amount: x.amount.value!, due: x.due.value, when: when(x.due.value), tentative: false, payment: x });
    }
    // Without a quote or a date there's no bill yet, only an estimate.
    if (line.finalBill > 0 && (line.quoted.value !== null || line.finalDue.value)) {
      const due = line.finalDue.value;
      dues.push({ ...base, key: `final-${line.id}`, type: "Final bill", amount: line.finalBill, due, when: when(due), tentative: line.quoted.value === null });
    }
  }
  dues.sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.name.localeCompare(b.name));

  return {
    lines,
    dues,
    totals: totalsOf(categorized ? lines.filter(isMain) : lines),
    categorized,
    issues,
    today,
  };
}

export type Bill = {
  lineId: string;
  name: string;
  vendors: string[];
  /** Everything still unpaid for this category. */
  amount: number;
  /** Set by whichever part is most urgent. */
  when: Due["when"];
  /** In the order they'd be paid, with the final bill last. */
  parts: [Due, ...Due[]];
};
const URGENCY: Due["when"][] = ["overdue", "upcoming", "later", "undated"];

/** One bill per category, so a deposit and its balance show as a single line. */
export function toBills(dues: Due[]): Bill[] {
  const byLine = new Map<string, Due[]>();
  for (const d of dues) byLine.set(d.lineId, [...(byLine.get(d.lineId) ?? []), d]);
  return [...byLine.values()].map((group) => {
    const parts = [...group.filter((d) => d.payment), ...group.filter((d) => !d.payment)] as [Due, ...Due[]];
    const { lineId, name, vendors } = parts[0];
    return {
      lineId,
      name,
      vendors,
      amount: cents(parts.reduce((t, d) => t + d.amount, 0)),
      when: URGENCY.find((w) => parts.some((d) => d.when === w))!,
      parts,
    };
  });
}
