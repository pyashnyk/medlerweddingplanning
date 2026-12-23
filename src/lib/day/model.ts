import { cellAt, columnOf, exact, type Cell, type Tab } from "../sheet/types";
import { formatTime, readTime, toInput } from "../times";

export const PARTS = ["Getting ready", "Ceremony", "Cocktail hour", "Reception", "After"] as const;
export type Part = (typeof PARTS)[number];

/** Each list has its own tab, one row per entry. Removed rows stay, marked Removed. */
export const LISTS = {
  event: {
    tab: "Wedding Day",
    id: "Event ID",
    prefix: "E",
    columns: {
      part: "Part of Day",
      order: "Order",
      start: "Start Time",
      minutes: "Minutes",
      title: "Event",
      location: "Location",
      person: "Person in Charge",
      overlap: "Overlap OK",
      notes: "Notes",
      status: "Status",
    },
  },
  music: {
    tab: "Wedding Music",
    id: "Music ID",
    prefix: "M",
    columns: {
      part: "Part of Day",
      order: "Order",
      title: "Moment",
      eventId: "Event ID",
      song: "Song",
      artist: "Artist",
      link: "Link",
      player: "Played By",
      notes: "Notes",
      status: "Status",
    },
  },
  contact: {
    tab: "Wedding Contacts",
    id: "Contact ID",
    prefix: "C",
    columns: {
      order: "Order",
      title: "Name",
      role: "Role",
      phone: "Phone",
      email: "Email",
      notes: "Notes",
      status: "Status",
    },
  },
} as const;
export type ListName = keyof typeof LISTS;
export const DAY_TABS = Object.values(LISTS).map((l) => l.tab);
export const headersOf = (list: ListName) => [LISTS[list].id, ...Object.values(LISTS[list].columns)];

/** A cell ready for a form: `v` fills the input, `exact` detects newer changes. */
export type Slot = { v: string; exact: string; formula: boolean };
export type Row = { id: string; order: number; f: Record<string, Slot> };
export type DayEvent = Row & {
  part: Part;
  title: string;
  start: number | null;
  minutes: number | null;
  location: string;
  person: string;
  overlapOk: boolean;
  notes: string;
};
export type Music = Row & {
  part: Part;
  title: string;
  eventId: string;
  song: string;
  artist: string;
  link: string;
  player: string;
  notes: string;
};
export type Contact = Row & { title: string; role: string; phone: string; email: string; notes: string };
export type DayData = { events: DayEvent[]; music: Music[]; contacts: Contact[]; issues: string[] };

export const NUMERIC = new Set(["order", "start", "minutes"]);

export function isDaySetUp(tabs: Map<string, Tab>): boolean {
  return (Object.keys(LISTS) as ListName[]).every((l) => {
    const tab = tabs.get(LISTS[l].tab);
    return tab && headersOf(l).every((h) => columnOf(tab, h) >= 0);
  });
}

/** Only ordinary web links are ever made clickable. */
export function safeLink(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

export const telLink = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

function readRows(tab: Tab, list: ListName, issues: string[]): Row[] {
  const { id: idHeader, columns } = LISTS[list];
  const rows: Row[] = [];
  const seen = new Set<string>();
  for (let r = 1; r < tab.cells.length; r++) {
    const at = (h: string): Cell => cellAt(tab, r, columnOf(tab, h));
    const id = at(idHeader).value.trim();
    const title = at(columns.title).value.trim();
    if (!id && !title) continue;
    if (at(columns.status).value.trim() === "Removed") continue;
    if (!id || seen.has(id)) {
      issues.push(`"${title}" in ${tab.title} has ${id ? "a repeated" : "no"} ID, so it isn't shown. Add it here instead.`);
      continue;
    }
    seen.add(id);
    const f: Record<string, Slot> = {};
    for (const [field, header] of Object.entries(columns)) {
      const cell = at(header);
      const time = field === "start" ? readTime(cell) : null;
      if (field === "start" && cell.value.trim() && time === null) {
        issues.push(`${title}: "${cell.value}" isn't a time the site can read. Try 4:30 PM.`);
      }
      f[field] = {
        v: field === "start" ? (time === null ? "" : toInput(time)) : field === "minutes" ? String(cell.num ?? cell.value) : cell.value,
        exact: NUMERIC.has(field) ? exact(cell) : cell.value,
        formula: Boolean(cell.formula),
      };
    }
    rows.push({ id, order: at(columns.order).num ?? r * 10_000, f });
  }
  return rows.sort((a, b) => a.order - b.order);
}

const partOf = (row: Row): Part => PARTS.find((p) => p === row.f.part!.v.trim()) ?? "Reception";
const byPart = <T extends { part: Part; order: number }>(rows: T[]) =>
  rows.sort((a, b) => PARTS.indexOf(a.part) - PARTS.indexOf(b.part) || a.order - b.order);

export function readDay(tabs: Map<string, Tab>): DayData {
  const issues: string[] = [];
  const rows = (l: ListName) => readRows(tabs.get(LISTS[l].tab)!, l, issues);
  const t = (r: Row, k: string) => r.f[k]!.v.trim();
  const events = byPart(
    rows("event").map((r): DayEvent => {
      const minutes = Number(t(r, "minutes"));
      return {
        ...r,
        part: partOf(r),
        title: t(r, "title"),
        start: r.f.start!.v ? readTime({ value: r.f.start!.v }) : null,
        minutes: t(r, "minutes") && Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : null,
        location: t(r, "location"),
        person: t(r, "person"),
        overlapOk: t(r, "overlap").toLowerCase() === "yes",
        notes: t(r, "notes"),
      };
    }),
  );
  const music = byPart(
    rows("music").map((r): Music => ({
      ...r,
      part: partOf(r),
      title: t(r, "title"),
      eventId: t(r, "eventId"),
      song: t(r, "song"),
      artist: t(r, "artist"),
      link: t(r, "link"),
      player: t(r, "player"),
      notes: t(r, "notes"),
    })),
  );
  const contacts = rows("contact").map((r): Contact => ({
    ...r,
    title: t(r, "title"),
    role: t(r, "role"),
    phone: t(r, "phone"),
    email: t(r, "email"),
    notes: t(r, "notes"),
  }));
  return { events, music, contacts, issues };
}

const people = (s: string) =>
  s
    .toLowerCase()
    .split(/\s*(?:,|&|\/|\band\b)\s*/)
    .filter(Boolean);

export type Flag = { ids: string[]; level: "clash" | "overlap" | "order"; text: string };

/** Overlapping times, and events listed out of time order. */
export function findFlags(events: DayEvent[]): Flag[] {
  const flags: Flag[] = [];
  const timed = events.filter((e) => e.start !== null);
  timed.forEach((a, i) => {
    const next = timed[i + 1];
    if (next && next.start! < a.start!) {
      flags.push({
        ids: [next.id, a.id],
        level: "order",
        text: `${next.title} (${formatTime(next.start!)}) is listed after ${a.title} (${formatTime(a.start!)}).`,
      });
    }
    for (const b of timed.slice(i + 1)) {
      if (!a.minutes || !b.minutes || a.overlapOk || b.overlapOk) continue;
      if (a.start! >= b.start! + b.minutes || b.start! >= a.start! + a.minutes) continue;
      const who = people(a.person).find((p) => people(b.person).includes(p));
      const where = a.location && a.location.toLowerCase() === b.location.toLowerCase();
      const from = Math.max(a.start!, b.start!);
      const to = Math.min(a.start! + a.minutes, b.start! + b.minutes);
      flags.push({
        ids: [a.id, b.id],
        level: who || where ? "clash" : "overlap",
        text: `${a.title} and ${b.title} overlap from ${formatTime(from)} to ${formatTime(to)}${
          who ? `, and both need ${a.person.split(/\s*(?:,|&|\/|\band\b)\s*/i).find((p) => p.toLowerCase() === who)}` : where ? `, both in ${a.location}` : ""
        }.`,
      });
    }
  });
  return flags;
}

/** Order number that puts a row between two others, without renumbering the rest. */
export function orderBetween(before: number | undefined, after: number | undefined): number {
  if (before === undefined && after === undefined) return 1000;
  if (before === undefined) return after! - 1000;
  if (after === undefined) return before + 1000;
  return (before + after) / 2;
}

/** New start times that run a part's timed events back to back, in the listed order. */
export function fitTimes(events: DayEvent[]): { id: string; start: number }[] {
  const timed = events.filter((e) => e.start !== null);
  let at = Math.min(...timed.map((e) => e.start!));
  return timed.map((e) => {
    const start = at;
    at += e.minutes ?? 0;
    return { id: e.id, start };
  });
}
