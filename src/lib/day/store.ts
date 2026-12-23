import { GUEST_TAB, HOUSEHOLD_TAB, isSetUp, SETTINGS_HEADERS, SETTINGS_TAB, text } from "../guests/model";
import { newId } from "../ids";
import { LOG_TAB, logOp, oneAtATime, rowsWithId, saveEdits, type SaveResult } from "../sheet/safe-save";
import { rowValues, type CellInput, type Op, type SheetGateway, type Tab } from "../sheet/types";
import { isIsoDay } from "../dates";
import { fromInput, toFraction } from "../times";
import {
  DAY_TABS,
  headersOf,
  isDaySetUp,
  LISTS,
  NUMERIC,
  orderBetween,
  PARTS,
  readDay,
  safeLink,
  type DayData,
  type ListName,
} from "./model";
import { STARTER_EVENTS } from "./template";

export const DATE_KEY = "Wedding date";
export const PLACE_KEY = "Wedding venue";
export type DayInfo = { date: string; dateExact: string; place: string };
export type DayState =
  | { status: "guests-first" }
  | { status: "new"; date: string; place: string }
  | ({ status: "ready"; info: DayInfo } & DayData);

const stop = (message: string): SaveResult => ({ ok: false, reason: "blocked", message });

function setting(tab: Tab, key: string): string {
  for (let r = 1; r < tab.cells.length; r++) {
    if (text(tab, r, "Setting").trim() === key) return text(tab, r, "Value");
  }
  return "";
}

export async function readWeddingDay(gateway: SheetGateway): Promise<DayState> {
  const tabs = await gateway.read([GUEST_TAB, HOUSEHOLD_TAB, SETTINGS_TAB, LOG_TAB, ...DAY_TABS]);
  if (!isSetUp(tabs) || !tabs.has(LOG_TAB)) return { status: "guests-first" };
  const settings = tabs.get(SETTINGS_TAB)!;
  const dateExact = setting(settings, DATE_KEY);
  const date = isIsoDay(dateExact.trim()) ? dateExact.trim() : "";
  const place = setting(settings, PLACE_KEY);
  if (!isDaySetUp(tabs)) {
    const partial = DAY_TABS.find((t) => tabs.has(t));
    if (partial) throw new Error(`The "${partial}" tab is missing columns the site needs.`);
    return { status: "new", date, place };
  }
  const data = readDay(tabs);
  if (dateExact && !date) data.issues.push(`"${dateExact}" isn't a date the site can read. Use a form like 2027-05-01.`);
  return { status: "ready", info: { date, dateExact, place }, ...data };
}

const count = (num: number): CellInput => ({ num, format: "count" });
const time = (minutes: number): CellInput => ({ num: toFraction(minutes), format: "time" });

export function setUpDay(
  gateway: SheetGateway,
  input: { date: string; place: string; ceremony: string },
  who: string,
): Promise<SaveResult> {
  return oneAtATime(async () => {
    const start = fromInput(input.ceremony);
    if (!isIsoDay(input.date) || start === null) return stop("Enter the wedding date and ceremony time.");
    const tabs = await gateway.read([GUEST_TAB, HOUSEHOLD_TAB, SETTINGS_TAB, LOG_TAB, ...DAY_TABS]);
    if (!isSetUp(tabs) || !tabs.has(LOG_TAB)) return stop("Set up your guests first.");
    const taken = DAY_TABS.find((t) => tabs.has(t));
    if (taken) return stop(`There's already a tab called "${taken}". Reload the page.`);

    const ops: Op[] = (Object.keys(LISTS) as ListName[]).map((l) => ({
      kind: "addTab",
      tab: LISTS[l].tab,
      headers: headersOf(l),
    }));
    const settings = tabs.get(SETTINGS_TAB)!;
    for (const [key, value] of [
      [DATE_KEY, input.date],
      [PLACE_KEY, input.place.trim()],
    ] as const) {
      if (rowsWithId(settings, SETTINGS_HEADERS[0]!, key).length === 0) {
        ops.push({ kind: "append", tab: SETTINGS_TAB, values: [key, value] });
      }
    }
    const row = (list: ListName, id: string, v: Record<string, CellInput>) =>
      ops.push({
        kind: "append",
        tab: LISTS[list].tab,
        values: [id, ...Object.keys(LISTS[list].columns).map((k) => v[k] ?? "")],
      });
    STARTER_EVENTS.forEach((e, i) => {
      const id = newId("E");
      const order = count((i + 1) * 1000);
      row("event", id, {
        part: e.part,
        order,
        title: e.title,
        location: e.location ?? "",
        notes: e.notes ?? "",
        status: "Active",
        start: e.key === "ceremony" ? time(start) : "",
      });
      if (e.music) row("music", newId("M"), { part: e.part, order, title: e.music, eventId: id, status: "Active" });
    });
    ops.push(logOp(who, LISTS.event.tab, "", "Setup", "", `${STARTER_EVENTS.length} events, ceremony at ${input.ceremony}`));
    await gateway.apply(ops);
    return { ok: true };
  });
}

/** Turns form text into what the sheet stores. Null means it isn't valid. */
export function toCellValue(list: ListName, field: string, raw: string): CellInput | null {
  if (!Object.hasOwn(LISTS[list].columns, field)) return null;
  const v = raw.trim();
  if (v.length > 1000) return null;
  switch (field) {
    case "title":
      return v || null;
    case "part":
      return (PARTS as readonly string[]).includes(v) ? v : null;
    case "status":
      return v === "Active" || v === "Removed" ? v : null;
    case "overlap":
      return v === "Yes" || v === "" ? v : null;
    case "order":
      return v && Number.isFinite(Number(v)) ? count(Number(v)) : null;
    case "minutes":
      return v === "" ? "" : /^\d{1,4}$/.test(v) && Number(v) > 0 && Number(v) <= 1440 ? count(Number(v)) : null;
    case "start": {
      const m = fromInput(v);
      return v === "" ? "" : m === null ? null : time(m);
    }
    case "link":
      return v === "" ? "" : safeLink(v) ? v : null;
    case "email":
      return v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null;
    case "phone":
      return /^[\d\s()+.x-]{0,30}$/i.test(v) ? v : null;
    default:
      return v;
  }
}

export type RowEdit = { id: string; field: string; from: string; to: string };
const HINTS: Record<string, string> = {
  title: "Enter a name.",
  minutes: "Enter the length in whole minutes, such as 30.",
  start: "Enter a time.",
  link: "Links should start with https://",
  email: "Check the email address.",
  phone: "Check the phone number.",
};

export async function saveRows(gateway: SheetGateway, list: ListName, edits: RowEdit[], who: string): Promise<SaveResult> {
  const out = [];
  for (const e of edits) {
    const to = toCellValue(list, e.field, e.to);
    if (to === null) return stop(HINTS[e.field] ?? "That change isn't valid.");
    out.push({
      tab: LISTS[list].tab,
      idColumn: LISTS[list].id,
      id: e.id,
      column: (LISTS[list].columns as Record<string, string>)[e.field]!,
      from: e.from,
      to,
      numeric: NUMERIC.has(e.field),
    });
  }
  return saveEdits(gateway, out, who);
}

/** Adds an entry at the end of its part of the day. */
export function addRow(gateway: SheetGateway, list: ListName, values: Record<string, string>, who: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    const tabs = await gateway.read([...DAY_TABS, LOG_TAB]);
    if (!isDaySetUp(tabs) || !tabs.has(LOG_TAB)) return stop("The wedding day needs setup first.");
    const { id: idHeader, columns, prefix, tab } = LISTS[list];
    const cells: Record<string, CellInput> = {};
    for (const [field, raw] of Object.entries({ ...values, status: "Active" })) {
      const v = toCellValue(list, field, raw);
      if (v === null) return stop(HINTS[field] ?? "Check the details.");
      cells[(columns as Record<string, string>)[field]!] = v;
    }
    if (!values.title?.trim()) return stop(HINTS.title!);
    const data = readDay(tabs);
    const rows = { event: data.events, music: data.music, contact: data.contacts }[list];
    const mates = list === "contact" ? rows : rows.filter((r) => "part" in r && r.part === values.part);
    const id = newId(prefix);
    cells[idHeader] = id;
    cells[columns.order] = count(orderBetween(mates.at(-1)?.order, undefined));
    await gateway.apply([
      { kind: "append", tab, values: rowValues(tabs.get(tab)!, cells) },
      logOp(who, tab, id, "Added", "", values.title.trim()),
    ]);
    return { ok: true };
  });
}
