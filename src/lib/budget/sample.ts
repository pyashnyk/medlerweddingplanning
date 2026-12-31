import { addDays, isoToSerial } from "../dates";
import { toCell } from "../sheet/memory";
import type { Cell, Tab } from "../sheet/types";
import { BUDGET_TAB, COST_CATEGORY, MAIN_CATEGORY, VENDOR_TAB } from "./model";

type Row = [item: string, budget: number, quote: number | null, deposit: number | null, paid: number | null, due: number | null];
/** Made-up amounts. The last number is the final due date, in days from today. */
const LINES: Row[] = [
  ["Venue", 9000, 8400, 2000, 2000, 75],
  ["Catering", 11000, 12600, 3150, 3150, 40],
  ["Beverage", 4000, null, null, null, null],
  ["Entertainment/Production", 2500, 2200, 1100, 1100, 21],
  ["Florals", 3000, 2750, 1375, null, 60],
  ["Attire", 2800, 2650, 2650, 2650, null],
  ["Hair/Makeup", 1500, 1400, 700, 700, null],
  ["Stationery", 600, 480, 100, 100, -6],
  ["Photographer", 4200, 4000, 1000, 1000, 90],
  ["Wedding Day Transportation", 900, null, null, null, null],
];
/** Everything else is a Wedding cost. */
const CATEGORIES: Record<string, string> = { Attire: "Groom Only", "Hair/Makeup": "Bride Only" };
/** Deposits worked out by a formula, as in a real sheet. */
const FORMULAS: Record<string, string> = { Catering: "=D3", "Entertainment/Production": "=D5" };
const VENDORS = [
  ["Larkspur Hall", "Venue", "Y"],
  ["Larkspur Hall", "Beverage", "Y"],
  ["Juniper & Salt Catering", "Catering", "Y"],
  ["Second Verse DJs", "DJ / Entertainment", "Y"],
  ["Wild Fern Florals", "Florals", "Y"],
  ["Halo Beauty", "Hair and Makeup", "Y"],
  ["Finch Paper Co.", "Stationery", "Y"],
  ["Ari Bloom Photo", "Photographer", "Y"],
  ["The Placeholder Hotel", "Hotel Block", "N"],
  ["TBD", "Transportation", "N"],
];

export function rawBudgetTabs(today: string): Tab[] {
  const amount = (n: number | null): Cell => toCell(n === null ? "" : { num: n, format: "money" });
  const headers = [
    "Item",
    "Budget",
    "Quoted Cost",
    "Deposit Amount",
    "Amount Paid to Date",
    "Remaining Balance",
    "When is the final payment due? ",
    COST_CATEGORY,
  ];
  const sum = (i: 1 | 2 | 3 | 4): Cell => ({
    ...amount(LINES.reduce((t, l) => t + (l[i] ?? 0), 0)),
    formula: `=SUM(${"ABCDE"[i]}2:${"ABCDE"[i]}${LINES.length + 1})`,
  });
  return [
    {
      title: BUDGET_TAB,
      sheetId: 3,
      rowCount: 500,
      columnCount: 25,
      cells: [
        headers.map((value) => ({ value })),
        ...LINES.map(([item, budget, quote, deposit, paid, due], i): Cell[] => [
          { value: item },
          amount(budget),
          amount(quote),
          amount(deposit),
          { ...amount(paid), ...(FORMULAS[item] ? { formula: FORMULAS[item] } : {}) },
          { ...amount((quote ?? 0) - (paid ?? 0)), formula: `=C${i + 2}-E${i + 2}` },
          due === null ? { value: "" } : toCell({ num: isoToSerial(addDays(today, due)), format: "date" }),
          { value: CATEGORIES[item] ?? MAIN_CATEGORY },
        ]),
        [{ value: "Total" }, sum(1), sum(2), sum(3), sum(4)],
      ],
    },
    {
      title: VENDOR_TAB,
      sheetId: 4,
      rowCount: 500,
      columnCount: 26,
      cells: [["Vendor", "Category", "Booked"], ...VENDORS].map((r) => r.map((value) => ({ value }))),
    },
  ];
}
