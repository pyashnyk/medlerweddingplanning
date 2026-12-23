import { createHash, randomInt } from "node:crypto";
import { LOG_HEADERS, LOG_TAB, logOp, oneAtATime, type SaveResult } from "../sheet/safe-save";
import { cellAt, columnOf, type Op, type SheetGateway, type Tab } from "../sheet/types";
import {
  ADDED_GUEST_COLUMNS,
  DEFAULT_MEALS,
  GUEST_TAB,
  HOUSEHOLD_ID,
  HOUSEHOLD_NAME,
  HOUSEHOLD_TAB,
  MEALS_KEY,
  OWN_GUEST_COLUMNS,
  SETTINGS_HEADERS,
  SETTINGS_TAB,
  text,
} from "./model";

export const SETUP_TABS = [GUEST_TAB, HOUSEHOLD_TAB, SETTINGS_TAB, LOG_TAB];

export type Match = {
  row: number;
  guest: string;
  /** exact: names are identical. likely: needs your OK. none: you choose. */
  kind: "exact" | "likely" | "none";
  householdRow: number | null;
  matchedName: string | null;
};
export type SetupPlan = {
  problems: string[];
  newTabs: string[];
  newGuestColumns: string[];
  newHouseholdColumns: string[];
  guestsNeedingIds: number;
  householdsNeedingIds: number;
  matches: Match[];
  households: { row: number; name: string }[];
  /** Named in a household but missing from the guest list. */
  unlisted: { name: string; household: string }[];
  fingerprint: string;
  done: boolean;
};

export function splitHousehold(name: string): string[] {
  return name
    .split(/\s*(?:,|&|\band\b)\s*/i)
    .map((n) => n.trim())
    .filter(Boolean);
}

const tokens = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\([^)]*'s [^)]*\)/g, " ") // "(Katie's SO)" is a note, not a name
    .replace(/[^a-z\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1);

function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length]!;
}

/** 0 means unrelated. Only ever used to suggest; you confirm each suggestion. */
export function similarity(a: string, b: string): number {
  const x = tokens(a);
  const y = tokens(b);
  if (!x.length || !y.length) return 0;
  const surname = x.slice(1).some((t) => y.slice(1).includes(t));
  const [f, g] = [x[0]!, y[0]!];
  let prefix = 0;
  while (prefix < f.length && f[prefix] === g[prefix]) prefix++;
  const first =
    f === g ? 1 : prefix >= 3 ? 0.8 : f.length > 3 && editDistance(f, g) <= 2 ? 0.7 : prefix >= 2 ? 0.5 : 0;
  if (surname && first) return 1 + first;
  if (surname && f[0] === g[0]) return 1.2; // "Tommy" and "Thomas"
  return 0;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function planSetup(tabs: Map<string, Tab>): SetupPlan {
  const g = tabs.get(GUEST_TAB);
  const h = tabs.get(HOUSEHOLD_TAB);
  const problems: string[] = [];
  if (!g) problems.push(`There is no "${GUEST_TAB}" tab.`);
  if (!h) problems.push(`There is no "${HOUSEHOLD_TAB}" tab.`);
  for (const c of g ? OWN_GUEST_COLUMNS : []) {
    if (columnOf(g!, c) < 0) problems.push(`"${GUEST_TAB}" has no "${c}" column.`);
  }
  if (h && columnOf(h, HOUSEHOLD_NAME) < 0) {
    problems.push(`"${HOUSEHOLD_TAB}" has no "${HOUSEHOLD_NAME}" column.`);
  }

  const fingerprint = createHash("sha256")
    .update(JSON.stringify([g?.cells, h?.cells].map((c) => c?.map((r) => r.map((x) => x.formula ?? x.value)))))
    .digest("hex");
  const empty: SetupPlan = {
    problems,
    newTabs: [],
    newGuestColumns: [],
    newHouseholdColumns: [],
    guestsNeedingIds: 0,
    householdsNeedingIds: 0,
    matches: [],
    households: [],
    unlisted: [],
    fingerprint,
    done: false,
  };
  if (problems.length) return empty;

  const households: { row: number; name: string }[] = [];
  let householdsNeedingIds = 0;
  for (let r = 1; r < h!.cells.length; r++) {
    const name = text(h!, r, HOUSEHOLD_NAME).trim();
    if (!name) continue;
    households.push({ row: r, name });
    if (!text(h!, r, HOUSEHOLD_ID).trim()) householdsNeedingIds++;
  }

  const slots = households.flatMap((hh) =>
    splitHousehold(hh.name).map((name) => ({ name, row: hh.row, household: hh.name, used: false })),
  );
  const matches: Match[] = [];
  let guestsNeedingIds = 0;
  const people: { row: number; name: string; linked: boolean }[] = [];
  for (let r = 1; r < g!.cells.length; r++) {
    const name = text(g!, r, "Name").trim();
    if (!name) continue;
    if (!text(g!, r, "Guest ID").trim()) guestsNeedingIds++;
    people.push({ row: r, name, linked: Boolean(text(g!, r, "Household ID").trim()) });
  }

  // Exact names claim their place first, so a near match can't take it.
  const unmatched: typeof people = [];
  for (const p of people) {
    const slot = slots.find((s) => !s.used && same(s.name, p.name));
    if (!slot) {
      unmatched.push(p);
      continue;
    }
    slot.used = true;
    if (!p.linked) {
      matches.push({ row: p.row, guest: p.name, kind: "exact", householdRow: slot.row, matchedName: slot.name });
    }
  }
  // Then the closest remaining pairs, best first.
  const pairs = unmatched
    .flatMap((p) => slots.filter((s) => !s.used).map((s) => ({ p, s, score: similarity(p.name, s.name) })))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const paired = new Set<number>();
  for (const { p, s } of pairs) {
    if (paired.has(p.row) || s.used) continue;
    paired.add(p.row);
    s.used = true;
    if (!p.linked) {
      matches.push({ row: p.row, guest: p.name, kind: "likely", householdRow: s.row, matchedName: s.name });
    }
  }
  for (const p of unmatched) {
    if (!paired.has(p.row) && !p.linked) {
      matches.push({ row: p.row, guest: p.name, kind: "none", householdRow: null, matchedName: null });
    }
  }
  matches.sort((a, b) => a.row - b.row);

  const plan: SetupPlan = {
    ...empty,
    newTabs: [SETTINGS_TAB, LOG_TAB].filter((t) => !tabs.has(t)),
    newGuestColumns: ADDED_GUEST_COLUMNS.filter((c) => columnOf(g!, c) < 0),
    newHouseholdColumns: columnOf(h!, HOUSEHOLD_ID) < 0 ? [HOUSEHOLD_ID] : [],
    guestsNeedingIds,
    householdsNeedingIds,
    matches,
    households,
    unlisted: slots.filter((s) => !s.used).map((s) => ({ name: s.name, household: s.household })),
  };
  plan.done =
    !plan.newTabs.length &&
    !plan.newGuestColumns.length &&
    !plan.newHouseholdColumns.length &&
    !guestsNeedingIds &&
    !householdsNeedingIds;
  return plan;
}

const LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; // no lookalikes such as 0/O or 1/I/L
export const newId = (prefix: "G" | "H") =>
  `${prefix}-${Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join("")}`;

/** First column with nothing in it, header or data, and nothing after it. */
const firstFreeColumn = (tab: Tab) =>
  Math.max(0, ...tab.cells.map((r) => r.findLastIndex((c) => c.value !== "" || c.formula) + 1));

export function applySetup(
  gateway: SheetGateway,
  /** Guest row to household row, or null for "no household". */
  choices: Record<number, number | null>,
  fingerprint: string,
  who: string,
): Promise<SaveResult> {
  return oneAtATime(async () => {
    const tabs = await gateway.read(SETUP_TABS);
    const plan = planSetup(tabs);
    if (plan.problems.length) return { ok: false, reason: "blocked", message: plan.problems.join(" ") };
    if (plan.fingerprint !== fingerprint) {
      return {
        ok: false,
        reason: "blocked",
        message: "The sheet changed while you were reviewing. Nothing was saved. Reload and check again.",
      };
    }
    const g = tabs.get(GUEST_TAB)!;
    const h = tabs.get(HOUSEHOLD_TAB)!;
    const ops: Op[] = [];
    if (!tabs.has(LOG_TAB)) ops.push({ kind: "addTab", tab: LOG_TAB, headers: LOG_HEADERS });
    if (!tabs.has(SETTINGS_TAB)) {
      ops.push({ kind: "addTab", tab: SETTINGS_TAB, headers: SETTINGS_HEADERS });
      ops.push({ kind: "append", tab: SETTINGS_TAB, values: [MEALS_KEY, DEFAULT_MEALS.join(" | ")] });
    }

    const placeColumns = (tab: Tab, wanted: string[]) => {
      let free = firstFreeColumn(tab);
      const at: Record<string, number> = {};
      for (const c of wanted) {
        const col = columnOf(tab, c);
        at[c] = col >= 0 ? col : free;
        if (col < 0) ops.push({ kind: "set", tab: tab.title, row: 0, col: free++, value: c });
      }
      // Sorting with a filter moves only the columns inside it, so it must cover these.
      const end = Math.max(...Object.values(at)) + 1;
      if (tab.filter && (tab.filter.range.endColumnIndex ?? Infinity) < end) {
        ops.push({ kind: "extendFilter", tab: tab.title, endColumn: end });
      }
      return at;
    };
    const gc = placeColumns(g, ADDED_GUEST_COLUMNS);
    const hc = placeColumns(h, [HOUSEHOLD_ID]);

    /** Only ever fills blank cells. */
    const fill = (tab: Tab, row: number, col: number, value: string) => {
      const cell = cellAt(tab, row, col);
      if (cell.formula || cell.value.trim()) return;
      ops.push({ kind: "set", tab: tab.title, row, col, value });
    };

    const householdIds = new Map<number, string>();
    for (const { row } of plan.households) {
      const id = text(h, row, HOUSEHOLD_ID).trim() || newId("H");
      householdIds.set(row, id);
      fill(h, row, hc[HOUSEHOLD_ID]!, id);
    }
    const needsHousehold = new Map(plan.matches.map((m) => [m.row, m]));
    let guests = 0;
    for (let row = 1; row < g.cells.length; row++) {
      if (!text(g, row, "Name").trim()) continue;
      if (!text(g, row, "Guest ID").trim()) guests++;
      fill(g, row, gc["Guest ID"]!, newId("G"));
      fill(g, row, gc["RSVP"]!, "Pending");
      const match = needsHousehold.get(row);
      if (!match) continue;
      const choice = match.kind === "exact" ? match.householdRow : choices[row];
      if (choice === undefined) {
        return { ok: false, reason: "blocked", message: `Choose a household for ${match.guest} first.` };
      }
      if (choice === null) continue;
      const id = householdIds.get(choice);
      if (!id) return { ok: false, reason: "blocked", message: `Unknown household for ${match.guest}.` };
      fill(g, row, gc["Household ID"]!, id);
    }
    ops.push(logOp(who, GUEST_TAB, "", "Setup", "", `Added IDs for ${guests} guests`));
    await gateway.apply(ops);

    const after = planSetup(await gateway.read(SETUP_TABS));
    return after.done
      ? { ok: true }
      : { ok: true, warning: "The sheet was edited during setup, so some rows still need IDs. Run setup again." };
  });
}
