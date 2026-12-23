import { cellAt, columnOf, type Tab } from "../sheet/types";

export const GUEST_TAB = "Individual Guests";
export const HOUSEHOLD_TAB = "Guests by Household";
export const SETTINGS_TAB = "Site Settings";
export const SETTINGS_HEADERS = ["Setting", "Value"];
export const MEALS_KEY = "Meal choices";
export const DEFAULT_MEALS = ["Beef", "Chicken", "Fish", "Vegetarian", "Kids"];

/** Columns you made. The site needs these to be there. */
export const OWN_GUEST_COLUMNS = ["Name", "Category", "Bride or Groom?", "Under 21?"];
/** Columns the site adds to the right of yours. */
export const ADDED_GUEST_COLUMNS = ["Guest ID", "Household ID", "RSVP", "Meal", "Dietary Needs"];
export const HOUSEHOLD_NAME = "Guest name";
export const HOUSEHOLD_ID = "Household ID";

export const RSVPS = ["Pending", "Attending", "Declined"] as const;
export type Rsvp = (typeof RSVPS)[number];

/** Editable fields, and the sheet column each one is stored in. */
export const FIELD_COLUMNS = {
  rsvp: "RSVP",
  meal: "Meal",
  dietary: "Dietary Needs",
  householdId: "Household ID",
} as const;
export type Field = keyof typeof FIELD_COLUMNS;

export type Guest = {
  id: string;
  name: string;
  category: string;
  side: string;
  under21: boolean;
  householdId: string;
  /** Exact cell text, used to detect newer changes. */
  rsvp: string;
  meal: string;
  dietary: string;
};
export type Household = { id: string; name: string };

export type GuestData = {
  guests: Guest[];
  households: Household[];
  meals: string[];
  mealsRaw: string;
  /** Rows the site can't edit safely until they're fixed. */
  issues: string[];
};

export function readRsvp(raw: string): Rsvp | null {
  const v = raw.trim().toLowerCase();
  if (v === "" || v === "pending") return "Pending";
  if (["attending", "yes", "y", "accepted"].includes(v)) return "Attending";
  if (["declined", "no", "n", "regrets"].includes(v)) return "Declined";
  return null;
}

export const parseMeals = (raw: string) => [
  ...new Set(raw.split("|").map((m) => m.trim()).filter(Boolean)),
];

export const text = (tab: Tab, row: number, header: string): string => {
  const col = columnOf(tab, header);
  return col < 0 ? "" : cellAt(tab, row, col).value;
};

export function isSetUp(tabs: Map<string, Tab>): boolean {
  const g = tabs.get(GUEST_TAB);
  const h = tabs.get(HOUSEHOLD_TAB);
  return Boolean(
    g &&
      h &&
      tabs.has(SETTINGS_TAB) &&
      ADDED_GUEST_COLUMNS.every((c) => columnOf(g, c) >= 0) &&
      columnOf(h, HOUSEHOLD_ID) >= 0,
  );
}

export function readGuestData(tabs: Map<string, Tab>): GuestData {
  const g = tabs.get(GUEST_TAB)!;
  const h = tabs.get(HOUSEHOLD_TAB)!;
  const s = tabs.get(SETTINGS_TAB);
  const issues: string[] = [];

  const households: Household[] = [];
  const seenHouseholds = new Set<string>();
  for (let r = 1; r < h.cells.length; r++) {
    const name = text(h, r, HOUSEHOLD_NAME).trim();
    const id = text(h, r, HOUSEHOLD_ID).trim();
    if (!name && !id) continue;
    if (!id) issues.push(`Household "${name}" has no ID yet.`);
    else if (seenHouseholds.has(id)) issues.push(`Household ID ${id} is used twice ("${name}").`);
    else {
      seenHouseholds.add(id);
      households.push({ id, name });
    }
  }

  const guests: Guest[] = [];
  const count = new Map<string, number>();
  for (let r = 1; r < g.cells.length; r++) {
    const name = text(g, r, "Name").trim();
    const id = text(g, r, "Guest ID").trim();
    if (!name && !id) continue;
    if (!id) {
      issues.push(`${name} has no Guest ID yet, so isn't shown or counted below.`);
      continue;
    }
    count.set(id, (count.get(id) ?? 0) + 1);
    if (count.get(id)! > 1) {
      issues.push(`Guest ID ${id} is on more than one row ("${name}"). Clear the copied ID, then run setup.`);
      continue;
    }
    const guest: Guest = {
      id,
      name,
      category: text(g, r, "Category").trim(),
      side: text(g, r, "Bride or Groom?").trim(),
      under21: text(g, r, "Under 21?").trim().toLowerCase() === "yes",
      householdId: text(g, r, "Household ID"),
      rsvp: text(g, r, "RSVP"),
      meal: text(g, r, "Meal"),
      dietary: text(g, r, "Dietary Needs"),
    };
    if (readRsvp(guest.rsvp) === null) {
      issues.push(`${name}'s RSVP says "${guest.rsvp}", which the site counts as pending.`);
    }
    if (guest.householdId && !seenHouseholds.has(guest.householdId.trim())) {
      issues.push(`${name} points to a household that no longer exists.`);
    }
    guests.push(guest);
  }

  let mealsRaw = "";
  if (s) {
    for (let r = 1; r < s.cells.length; r++) {
      if (text(s, r, "Setting").trim() === MEALS_KEY) mealsRaw = text(s, r, "Value");
    }
  }
  return { guests, households, meals: parseMeals(mealsRaw), mealsRaw, issues };
}

export type Totals = {
  invited: number;
  attending: number;
  declined: number;
  pending: number;
  /** Meals for attending guests only. */
  meals: { name: string; count: number }[];
  mealMissing: number;
  dietary: number;
};

export function totals(guests: Pick<Guest, "rsvp" | "meal" | "dietary">[], meals: string[]): Totals {
  const status = (g: { rsvp: string }) => readRsvp(g.rsvp) ?? "Pending";
  const attending = guests.filter((g) => status(g) === "Attending");
  const counts = new Map(meals.map((m) => [m, 0]));
  for (const g of attending) {
    const meal = g.meal.trim();
    if (meal) counts.set(meal, (counts.get(meal) ?? 0) + 1);
  }
  return {
    invited: guests.length,
    attending: attending.length,
    declined: guests.filter((g) => status(g) === "Declined").length,
    pending: guests.filter((g) => status(g) === "Pending").length,
    meals: [...counts].map(([name, count]) => ({ name, count })),
    mealMissing: attending.filter((g) => !g.meal.trim()).length,
    dietary: attending.filter((g) => g.dietary.trim()).length,
  };
}
