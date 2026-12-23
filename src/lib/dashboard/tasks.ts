import { toBills } from "../budget/model";
import { formatDay } from "../dates";
import { findFlags } from "../day/model";
import { totals } from "../guests/model";
import { money } from "../money";
import { findProblems } from "../venue/geometry";
import { stats } from "../venue/model";
import { PRIORITIES, quoteLead, suggest, type Priority } from "./priority";
import type { Dashboard } from "./read";

/** now: something is wrong or late. soon: coming up. decide: open questions. */
export type Level = "now" | "soon" | "decide";
export type Task = {
  level: Level;
  text: string;
  detail?: string;
  href: string;
  area: string;
  /** Only for open questions. `saved` is what the sheet holds, to detect newer changes. */
  priority?: { key: string; value: Priority; saved: string };
};

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const vendorOf = (b: { name: string; vendors: string[] }) =>
  b.vendors.filter((v) => !/^(tbd|tba)$/i.test(v)).join(", ") || b.name;

/** Everything across the site that needs one of you, most pressing first. */
export function findTasks({ guests, budget, venue, day, priorities }: Dashboard, daysLeft: number | null): Task[] {
  const out: Task[] = [];
  const add = (level: Level, area: string, href: string, text: string, detail?: string) =>
    out.push({ level, area, href, text, ...(detail ? { detail } : {}) });

  /** `lead` is how many months before the wedding it's usually settled. */
  const decide = (key: string, lead: number, area: string, href: string, text: string, detail?: string) => {
    const saved = priorities[key] ?? "";
    const value = PRIORITIES.find((p) => p === saved.trim()) ?? suggest(lead, daysLeft);
    out.push({
      level: "decide",
      area,
      href,
      text,
      detail: detail ?? `Usually settled ${many(lead, "month")} before`,
      priority: { key, value, saved },
    });
  };

  if (budget) {
    const bills = toBills(budget.dues);
    for (const b of bills) {
      if (b.when !== "overdue" && b.when !== "upcoming") continue;
      const due = b.parts.filter((p) => p.when === b.when);
      add(
        b.when === "overdue" ? "now" : "soon",
        "Budget",
        "/budget",
        `${b.when === "overdue" ? "Overdue" : "Pay"}: ${vendorOf(b)}, ${money(due.reduce((t, p) => t + p.amount, 0))}`,
        `Due ${formatDay(due[0]!.due!)}`,
      );
    }
    const undated = bills.filter((b) => b.when === "undated");
    if (undated.length) {
      decide(
        "due dates",
        12,
        "Budget",
        "/budget",
        `Add due dates for ${many(undated.length, "bill")}`,
        `${money(undated.reduce((t, b) => t + b.amount, 0))} has no date, so there can't be reminders`,
      );
    }
    for (const l of budget.lines) {
      if (l.quoted.value === null) decide(`quote ${l.id}`, quoteLead(l.name), "Budget", "/budget", `Get a quote: ${l.name}`);
    }
    if (budget.issues.length) add("now", "Budget", "/budget", `Fix ${many(budget.issues.length, "budget row")} in the sheet`, budget.issues[0]);
  }

  if (guests) {
    const sum = totals(guests.guests, guests.meals);
    if (sum.mealMissing) add("soon", "Guests", "/guests", `Choose meals for ${many(sum.mealMissing, "attending guest")}`);
    if (guests.issues.length) add("now", "Guests", "/guests", `Fix ${many(guests.issues.length, "guest row")} in the sheet`, guests.issues[0]);
  }

  if (venue) {
    for (const l of venue.layouts) {
      const s = stats(l.plan, venue.guests);
      const href = `/venue/${l.id}`;
      if (s.stale.length) add("now", "Venue", href, `Free ${many(s.stale.length, "seat")} in ${l.name}`, "Seated guests who aren't coming");
      const wrong = findProblems(l.plan.items, l.room, venue.rooms[l.room]).length;
      if (wrong) add("soon", "Venue", href, `Check ${many(wrong, "spot")} in ${l.name}`, "Overlaps, blocked openings or tight seating");
      // Before anyone is seated, a reminder for every layout would just be noise.
      if (s.seated && s.unseated.length) add("soon", "Venue", href, `Seat ${many(s.unseated.length, "attending guest")} in ${l.name}`);
    }
    if (venue.issues.length) add("now", "Venue", "/venue", `Fix ${many(venue.issues.length, "layout problem")} in the sheet`, venue.issues[0]);
    const rough = Object.entries(venue.rooms).filter(([, r]) => !r.measured).map(([name]) => name);
    if (rough.length) decide("room sizes", 6, "Venue", "/venue", "Get real room measurements", `${rough.join(" and ")} ${rough.length === 1 ? "is" : "are"} approximate`);
    if (venue.layouts.length && !venue.layouts.some((l) => l.plan.items.some((i) => i.kind === "dance"))) {
      decide("dance floor", 4, "Venue", "/venue", "Place the dance floor", "No layout has one");
    }
  }

  if (day) {
    const flags = findFlags(day.events);
    const clashes = flags.filter((f) => f.level !== "overlap");
    if (clashes.length) add("now", "Wedding day", "/wedding-day", `Fix ${many(clashes.length, "time clash", "time clashes")}`, clashes[0]!.text);
    const overlaps = flags.length - clashes.length;
    if (overlaps) add("soon", "Wedding day", "/wedding-day", `Check ${many(overlaps, "overlapping time")}`);
    if (day.issues.length) add("now", "Wedding day", "/wedding-day", `Fix ${many(day.issues.length, "wedding day row")} in the sheet`, day.issues[0]);
    const untimed = day.events.filter((e) => e.start === null).length;
    if (untimed) decide("event times", 2, "Wedding day", "/wedding-day", `Set times for ${many(untimed, "event")}`);
    const silent = day.music.filter((m) => !m.song).length;
    if (silent) decide("songs", 3, "Wedding day", "/wedding-day", `Pick songs for ${many(silent, "moment")}`);
    if (!day.contacts.length) decide("contacts", 1, "Wedding day", "/wedding-day", "Add contacts for the day", "Then they're one tap away in the phone view");
  }

  const rank: Level[] = ["now", "soon", "decide"];
  const weight = (t: Task) => (t.priority ? PRIORITIES.indexOf(t.priority.value) : 0);
  return out.sort((a, b) => rank.indexOf(a.level) - rank.indexOf(b.level) || weight(a) - weight(b));
}
