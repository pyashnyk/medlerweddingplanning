import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  BUDGET_TAB,
  bookedFirst,
  byCategory,
  COST_CATEGORY,
  isBudgetSetUp,
  isTotalRow,
  PAYMENT_TAB,
  readBudget,
  toBills,
  VENDOR_TAB,
  type Line,
} from "@/lib/budget/model";
import { addPayment } from "@/lib/budget/payments";
import { rawBudgetTabs } from "@/lib/budget/sample";
import { applyBudgetSetup, BUDGET_SETUP_TABS, importPayments, planBudget } from "@/lib/budget/setup";
import { addDays, isoToSerial, readDay, serialToIso, today } from "@/lib/dates";
import { parseMoney } from "@/lib/money";
import { GoogleSheetGateway } from "@/lib/sheet/google";
import { MemoryGateway } from "@/lib/sheet/memory";
import { saveEdits } from "@/lib/sheet/safe-save";
import { columnOf } from "@/lib/sheet/types";

const NOW = "2027-03-10";
let gw: MemoryGateway;
const tab = (t: string) => gw.tabs.get(t)!;
const data = (now = NOW) => readBudget(gw.tabs, now);
const line = (name: string): Line => data().lines.find((l) => l.name === name)!;
const plan = async () => planBudget(await gw.read(BUDGET_SETUP_TABS));
async function setup(paid = true) {
  const p = await plan();
  return applyBudgetSetup(
    gw,
    {
      paid: Object.fromEntries(p.newLines.map((l) => [l.row, paid])),
      links: Object.fromEntries(p.links.map((l) => [l.row, l.lineRow])),
    },
    p.fingerprint,
    "T",
  );
}
const quote = (l: Line, to: number) => ({
  tab: BUDGET_TAB,
  idColumn: "Budget ID",
  id: l.id,
  column: "Quoted Cost",
  from: l.quoted.exact,
  to,
  numeric: true,
});

beforeEach(async () => {
  gw = new MemoryGateway(rawBudgetTabs(NOW));
  expect(await setup()).toEqual({ ok: true });
});

describe("money and dates", () => {
  it("reads amounts and rejects anything unclear", () => {
    expect(["$1,200.50", "0", " 75 "].map(parseMoney)).toEqual([1200.5, 0, 75]);
    expect(["", "TBD", "-5", "1.234", "12-15"].map(parseMoney)).toEqual([null, null, null, null, null]);
  });
  it("reads dates however they were typed", () => {
    expect(isoToSerial("2027-05-01")).toBe(46508);
    expect(serialToIso(46508)).toBe("2027-05-01");
    for (const value of ["2027-05-01", "5/1/2027", "May 1, 2027", "May 1st 2027"]) {
      expect(readDay({ value })).toBe("2027-05-01");
    }
    expect(readDay({ value: "whatever it looks like", num: 46508 })).toBe("2027-05-01");
    for (const value of ["May 1", "2/30/2027", "soon"]) expect(readDay({ value })).toBeNull();
  });
  it("uses the wedding's time zone for today", () => {
    expect(today("America/Chicago", new Date("2027-03-11T03:00:00Z"))).toBe("2027-03-10");
  });
});

describe("budget setup", () => {
  it("changes no existing cell", () => {
    for (const original of rawBudgetTabs(NOW)) {
      original.cells.forEach((row, r) =>
        row.forEach((c, i) => expect(tab(original.title).cells[r]![i]).toEqual(c)),
      );
    }
    expect(isBudgetSetUp(gw.tabs)).toBe(true);
  });
  it("skips the Total row", () => {
    expect(data().lines.map((l) => l.name)).not.toContain("Total");
    expect(tab(BUDGET_TAB).cells.at(-1)).toHaveLength(5);
  });
  it("links vendors whose category is worded differently", () => {
    expect(line("Entertainment/Production").vendors).toEqual(["Second Verse DJs"]);
    expect(line("Hair/Makeup").vendors).toEqual(["Halo Beauty"]);
    expect(line("Wedding Day Transportation").vendors).toEqual(["TBD"]);
    expect(data().issues).toEqual([]);
  });
  it("asks before trusting a paid amount that comes from a formula", async () => {
    gw = new MemoryGateway(rawBudgetTabs(NOW));
    const p = await plan();
    expect(p.newLines.filter((l) => l.confirmPaid !== null).map((l) => l.name)).toEqual([
      "Catering",
      "Entertainment/Production",
    ]);
    const links = Object.fromEntries(p.links.map((l) => [l.row, l.lineRow]));
    expect(await applyBudgetSetup(gw, { paid: {}, links }, p.fingerprint, "T")).toMatchObject({ ok: false });
    await setup(false);
    expect(line("Catering").paid).toBe(0);
    expect(line("Venue").paid).toBe(2000);
  });
  it("imports a line added later without repeating the others", async () => {
    const count = tab(PAYMENT_TAB).cells.length;
    tab(BUDGET_TAB).cells.splice(3, 0, [
      { value: "Cake" },
      { value: "$500", num: 500 },
      { value: "$450", num: 450 },
      { value: "$100", num: 100 },
    ]);
    expect(data().issues[0]).toContain("Cake");
    expect((await setup()).ok).toBe(true);
    expect(tab(PAYMENT_TAB).cells).toHaveLength(count + 1);
    expect(line("Cake").finalBill).toBe(350);
  });
  it("turns deposit and paid columns into payments", () => {
    expect(importPayments(100, 0, 500)).toEqual([{ type: "Deposit", amount: 100, status: "Due" }]);
    expect(importPayments(500, 500, 500)).toEqual([{ type: "Final bill", amount: 500, status: "Paid" }]);
    expect(importPayments(100, 150, 500)).toEqual([
      { type: "Deposit", amount: 100, status: "Paid" },
      { type: "Payment", amount: 50, status: "Paid" },
    ]);
    expect(importPayments(100, 40, 500)).toEqual([
      { type: "Payment", amount: 40, status: "Paid" },
      { type: "Deposit", amount: 60, status: "Due" },
    ]);
    expect(importPayments(0, 0, null)).toEqual([]);
  });
});

describe("totals and due dates", () => {
  it("uses the estimate when there's no quote, never $0", () => {
    expect(line("Beverage")).toMatchObject({ cost: 4000, remaining: 4000 });
    expect(data().totals).toEqual({
      estimated: 35200,
      cost: 35330,
      quoted: 30430,
      tentative: 4900,
      paid: 7350,
      remaining: 27980,
      unquoted: 2,
    });
  });
  it("doesn't count a scheduled deposit twice in the final bill", () => {
    expect(line("Florals")).toMatchObject({ remaining: 2750, finalBill: 1375 });
    const dues = data().dues.filter((d) => d.name === "Florals");
    expect(dues.map((d) => d.amount)).toEqual([1375, 1375]);
  });
  it("shows a deposit and its balance as one bill, then only the balance", async () => {
    const bill = () => toBills(data().dues).filter((b) => b.name === "Florals");
    expect(bill()).toHaveLength(1);
    expect(bill()[0]).toMatchObject({ amount: 2750, when: "later" });
    expect(bill()[0]!.parts.map((p) => p.type)).toEqual(["Deposit", "Final bill"]);
    const p = line("Florals").payments[0]!;
    const edit = { tab: PAYMENT_TAB, idColumn: "Payment ID", id: p.id };
    await saveEdits(
      gw,
      [
        { ...edit, column: "Status", from: "Due", to: "Paid" },
        { ...edit, column: "Amount", from: p.amount.exact, to: 1000, numeric: true },
      ],
      "T",
    );
    expect(bill()[0]).toMatchObject({ amount: 1750 });
    expect(bill()[0]!.parts).toHaveLength(1);
  });
  it("places a bill by its most urgent part", () => {
    const [florals] = toBills(data(addDays(NOW, 61)).dues).filter((b) => b.name === "Florals");
    expect(florals!.when).toBe("overdue");
    expect(toBills(data().dues).reduce((t, b) => t + b.amount, 0)).toBe(data().dues.reduce((t, d) => t + d.amount, 0));
  });
  it("sorts payments into overdue, upcoming, later and undated", () => {
    const when = (name: string, now = NOW) => data(now).dues.find((d) => d.name === name && !d.payment)?.when;
    expect(when("Stationery")).toBe("overdue");
    expect(when("Entertainment/Production")).toBe("upcoming");
    expect(when("Catering")).toBe("later");
    expect(when("Hair/Makeup")).toBe("undated");
    expect(when("Beverage")).toBeUndefined();
    const due = addDays(NOW, 40);
    expect(when("Catering", due)).toBe("upcoming");
    expect(when("Catering", addDays(due, 1))).toBe("overdue");
    expect(when("Catering", addDays(due, -30))).toBe("upcoming");
    expect(when("Catering", addDays(due, -31))).toBe("later");
  });
  it("flags unreadable cells instead of guessing", () => {
    tab(BUDGET_TAB).cells[1]![2] = { value: "about 8k" };
    tab(BUDGET_TAB).cells[1]![6] = { value: "June" };
    expect(data().issues).toHaveLength(2);
  });
});

describe("cost categories", () => {
  const col = () => columnOf(tab(BUDGET_TAB), COST_CATEGORY);
  it("groups items with Wedding first", () => {
    const groups = byCategory([...data().lines].reverse());
    expect(groups.map((g) => g.name)).toEqual(["Wedding", "Bride Only", "Groom Only"]);
    expect(groups.flatMap((g) => g.lines)).toHaveLength(10);
  });
  it("still lists payments due outside Wedding", () => {
    expect(data().dues.map((d) => d.name)).toContain("Hair/Makeup");
  });
  it("flags an item without a category and leaves it out of the totals", () => {
    tab(BUDGET_TAB).cells[1]![col()] = { value: "" };
    expect(data().totals.estimated).toBe(26200);
    expect(data().issues).toEqual([expect.stringContaining("Venue has no Cost Category")]);
    expect(byCategory(data().lines).at(-1)!.name).toBe("");
  });
  it("counts everything when the sheet has no category column", () => {
    tab(BUDGET_TAB).cells[0]![col()] = { value: "Other" };
    expect(data()).toMatchObject({ categorized: false, issues: [], totals: { estimated: 39500 } });
  });
  it("never treats a labelled total as an item", async () => {
    tab(BUDGET_TAB).cells.push([{ value: "Total - Wedding Only (no bride/groom)" }, { value: "$35,200", num: 35200 }]);
    expect(data().issues).toEqual([]);
    expect((await plan()).done).toBe(true);
    expect(["Total", "Subtotal:", "Total (all)"].every(isTotalRow)).toBe(true);
    expect(isTotalRow("Total Party Rentals")).toBe(false);
  });
  it("marks a dated bill without a quote as tentative", () => {
    tab(BUDGET_TAB).cells[3]![6] = { value: "5/1/2027" };
    expect(data().dues.filter((d) => d.tentative).map((d) => d.name)).toEqual(["Beverage"]);
  });
});

describe("booked vendors", () => {
  const vendorRow = (item: string) => tab(VENDOR_TAB).cells.find((r) => r[3]?.value === line(item).id)!;
  it("puts items that aren't booked last, otherwise in sheet order", () => {
    vendorRow("Venue")[2] = { value: "N" };
    const names = bookedFirst(data().lines).map((l) => l.name);
    expect(names.slice(0, 2)).toEqual(["Catering", "Beverage"]);
    expect(names.slice(-2)).toEqual(["Venue", "Wedding Day Transportation"]);
  });
  it("trusts the sheet's answer over the quote", () => {
    expect(line("Beverage")).toMatchObject({ booked: true, quoted: { value: null } });
    vendorRow("Catering")[2] = { value: "N" };
    expect(line("Catering").booked).toBe(false);
  });
  it("goes by the quote or payments when there's no vendor", () => {
    expect(line("Attire")).toMatchObject({ booked: true, vendors: [] });
    vendorRow("Wedding Day Transportation")[0] = { value: "" };
    expect(line("Wedding Day Transportation").booked).toBe(false);
    tab(BUDGET_TAB).cells[10]![2] = { value: "$0.00", num: 0 };
    expect(line("Wedding Day Transportation").booked).toBe(false);
  });
});

describe("saving money", () => {
  it("records a final bill once, even if both of you press it", async () => {
    const l = line("Catering");
    const pay = {
      lineId: l.id,
      type: "Final bill" as const,
      amount: l.finalBill,
      status: "Paid" as const,
      due: l.finalDue.value,
      paidOn: NOW,
      notes: "",
      expectFinalBill: l.finalBill,
    };
    const results = await Promise.all([addPayment(gw, pay, NOW, "A"), addPayment(gw, pay, NOW, "B")]);
    expect(results.map((r) => r.ok)).toEqual([true, false]);
    expect(line("Catering")).toMatchObject({ paid: 12600, remaining: 0, finalBill: 0 });
  });
  it("notices a change of cents hidden by rounding", async () => {
    const l = line("Venue");
    const cell = tab(BUDGET_TAB).cells[1]!;
    cell[2] = { value: "$8,400", num: 8400.4 };
    expect(await saveEdits(gw, [quote(l, 9000)], "T")).toMatchObject({
      reason: "conflict",
      conflicts: [{ theirsExact: "8400.4" }],
    });
  });
  it("saves numbers as numbers and leaves formulas alone", async () => {
    expect(await saveEdits(gw, [quote(line("Venue"), 9000.5)], "T")).toEqual({ ok: true });
    expect(tab(BUDGET_TAB).cells[1]![2]).toMatchObject({ num: 9000.5 });
    const l = line("Catering");
    const edit = { ...quote(l, 1), column: "Amount Paid to Date", from: l.sheetPaid.exact };
    expect(await saveEdits(gw, [edit], "T")).toMatchObject({ reason: "blocked" });
    expect(tab(BUDGET_TAB).cells[2]![4]!.formula).toBe("=D3");
  });
  it("drops removed payments from the totals but keeps the row", async () => {
    const p = line("Venue").payments[0]!;
    const rows = tab(PAYMENT_TAB).cells.length;
    const edit = { tab: PAYMENT_TAB, idColumn: "Payment ID", id: p.id, column: "Status", from: "Paid", to: "Removed" };
    expect((await saveEdits(gw, [edit], "T")).ok).toBe(true);
    expect(line("Venue").paid).toBe(0);
    expect(tab(PAYMENT_TAB).cells).toHaveLength(rows);
  });
  it("sends real numbers and date formats to Google", async () => {
    const request = vi.fn(async (_path: string, _init?: any) => ({
      sheets: [{ properties: { sheetId: 1, title: "P", gridProperties: { columnCount: 5 } } }],
    }));
    await new GoogleSheetGateway(request as never).apply([
      { kind: "set", tab: "P", row: 1, col: 1, value: 12.5 },
      { kind: "append", tab: "P", values: ["x", { num: 46508, format: "date" }] },
    ]);
    const [set, append] = request.mock.calls[1]![1].data.requests;
    expect(set.updateCells).toMatchObject({
      rows: [{ values: [{ userEnteredValue: { numberValue: 12.5 } }] }],
      fields: "userEnteredValue",
    });
    expect(append.appendCells.rows[0].values[1]).toMatchObject({
      userEnteredValue: { numberValue: 46508 },
      userEnteredFormat: { numberFormat: { type: "DATE" } },
    });
    expect(append.appendCells.fields).toContain("numberFormat");
  });
  it("finds columns wherever they are", () => {
    expect(columnOf(tab(BUDGET_TAB), "When is the final payment due?")).toBe(6);
    expect(columnOf(tab(VENDOR_TAB), "Budget ID")).toBe(3);
  });
});
