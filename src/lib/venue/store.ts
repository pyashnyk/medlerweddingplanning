import { createHash, randomInt } from "node:crypto";
import { GUEST_TAB, HOUSEHOLD_TAB, isSetUp, readGuestData, readRsvp, SETTINGS_HEADERS, SETTINGS_TAB, text } from "../guests/model";
import { newId } from "../ids";
import { LOG_TAB, logOp, oneAtATime, rowsWithId } from "../sheet/safe-save";
import { cellAt, columnOf, type Op, type SheetGateway, type Tab } from "../sheet/types";
import { ROOM_SHAPES, sizeText, starterPlan } from "./geometry";
import {
  fromTab,
  LAYOUT_HEADERS,
  planError,
  ROOMS,
  tabContent,
  toRows,
  type Layout,
  type LayoutInfo,
  type Plan,
  type RoomName,
  type RoomSize,
  type SeatGuest,
} from "./model";

export const INDEX_TAB = "Site Layouts";
export const INDEX_HEADERS = ["Layout ID", "Name", "Room", "Tab Number", "Status", "Saved At (UTC)", "Saved By"];
const BASE_TABS = [GUEST_TAB, HOUSEHOLD_TAB, SETTINGS_TAB, INDEX_TAB, LOG_TAB];
export const roomKey = (room: RoomName) => `${room} size`;
const tabTitle = (name: string) => `Layout - ${name}`;

export type VenueState =
  | { status: "guests-first" }
  | { status: "new"; guestCount: number; taken: string[] }
  | { status: "ready"; layouts: Layout[]; rooms: Record<RoomName, RoomSize>; guests: SeatGuest[]; issues: string[] };

export type LayoutResult =
  | { ok: true; id: string; version: string; warning?: string }
  | { ok: false; reason: "blocked"; message: string }
  | { ok: false; reason: "conflict"; savedBy: string; savedAt: string; version: string };

const stop = (message: string) => ({ ok: false, reason: "blocked", message }) as const;
export const versionOf = (tab: Tab) => createHash("sha256").update(tabContent(tab)).digest("hex").slice(0, 32);

export function readRooms(settings: Tab): { rooms: Record<RoomName, RoomSize>; issues: string[] } {
  const issues: string[] = [];
  const rooms = Object.fromEntries(
    ROOMS.map((room) => {
      let raw = "";
      for (let r = 1; r < settings.cells.length; r++) {
        if (text(settings, r, "Setting").trim() === roomKey(room)) raw = text(settings, r, "Value");
      }
      const m = /^\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*ft(,\s*approximate)?\s*$/i.exec(raw);
      const [w, d] = [Number(m?.[1]), Number(m?.[2])];
      if (m && w >= 10 && w <= 300 && d >= 10 && d <= 300) return [room, { w, d, measured: !m[3], exact: raw }];
      if (raw) issues.push(`"${raw}" isn't a size the site can read for the ${room}, so a rough guess is used.`);
      return [room, { ...ROOM_SHAPES[room].size, measured: false, exact: raw }];
    }),
  ) as Record<RoomName, RoomSize>;
  return { rooms, issues };
}

type IndexRow = LayoutInfo & { row: number; sheetId: number; active: boolean };
function readIndex(tab: Tab): { rows: IndexRow[]; issues: string[] } {
  const issues: string[] = [];
  const rows: IndexRow[] = [];
  for (let r = 1; r < tab.cells.length; r++) {
    const id = text(tab, r, "Layout ID").trim();
    const name = text(tab, r, "Name").trim();
    if (!id && !name) continue;
    const room = ROOMS.find((x) => x === text(tab, r, "Room").trim());
    const sheetId = cellAt(tab, r, columnOf(tab, "Tab Number")).num;
    if (!id || !room || sheetId === undefined || rows.some((x) => x.id === id)) {
      issues.push(`Row ${r + 1} of "${INDEX_TAB}" can't be read, so that layout isn't shown.`);
      continue;
    }
    rows.push({
      row: r,
      id,
      name,
      room,
      sheetId,
      active: text(tab, r, "Status").trim() !== "Archived",
      savedAt: text(tab, r, "Saved At (UTC)"),
      savedBy: text(tab, r, "Saved By"),
    });
  }
  return { rows, issues };
}

export async function readVenue(gateway: SheetGateway): Promise<VenueState> {
  const list = await gateway.list();
  const titles = new Map(list.map((t) => [t.sheetId, t.title]));
  const base = await gateway.read(BASE_TABS);
  if (!isSetUp(base) || !base.has(LOG_TAB)) return { status: "guests-first" };
  const data = readGuestData(base);
  const indexTab = base.get(INDEX_TAB);
  if (!indexTab) return { status: "new", guestCount: data.guests.length, taken: list.map((t) => t.title) };

  const households = new Map(data.households.map((h) => [h.id, h.name]));
  const guests: SeatGuest[] = data.guests.map((g) => ({
    id: g.id,
    name: g.name,
    household: households.get(g.householdId.trim()) ?? "No household",
    status: readRsvp(g.rsvp) ?? "Pending",
  }));
  const { rooms, issues } = readRooms(base.get(SETTINGS_TAB)!);
  const index = readIndex(indexTab);
  issues.push(...index.issues);
  const active = index.rows.filter((r) => r.active);
  const tabs = await gateway.read(active.flatMap((r) => titles.get(r.sheetId) ?? []));
  const layouts: Layout[] = [];
  for (const { id, name, room, savedAt, savedBy, sheetId } of active) {
    const tab = tabs.get(titles.get(sheetId) ?? "");
    if (!tab) {
      issues.push(`The tab for "${name}" was deleted from the sheet.`);
      continue;
    }
    layouts.push({ id, name, room, savedAt, savedBy, ...fromTab(tab), version: versionOf(tab) });
  }
  return { status: "ready", layouts, rooms, guests, issues };
}

const newTabNumber = (used: Set<number>) => {
  let n: number;
  do n = randomInt(1_000_000, 2_000_000_000);
  while (used.has(n));
  used.add(n);
  return n;
};

function createOps(name: string, room: RoomName, plan: Plan, names: Map<string, string>, who: string, used: Set<number>) {
  const id = newId("L");
  const sheetId = newTabNumber(used);
  const ops: Op[] = [
    { kind: "addTab", tab: tabTitle(name), headers: LAYOUT_HEADERS, sheetId },
    { kind: "replaceRows", tab: tabTitle(name), columns: LAYOUT_HEADERS.length, rows: toRows(plan, names) },
    { kind: "append", tab: INDEX_TAB, values: [id, name, room, sheetId, "Active", new Date().toISOString(), who] },
    logOp(who, tabTitle(name), id, "New layout", "", name),
  ];
  return { id, ops };
}

export function nameError(name: string, titles: string[]): string | null {
  if (!name) return "Enter a name.";
  if (name.length > 50 || /[\u0000-\u001f[\]*?/\\:]/.test(name)) return "Use a shorter name without / \\ : * ? [ or ].";
  return titles.some((t) => t.toLowerCase() === tabTitle(name).toLowerCase())
    ? `There's already a tab called "${tabTitle(name)}". Choose another name.`
    : null;
}

export const STARTERS = [
  { name: "Ceremony", room: "Main Hall" },
  { name: "Cocktail hour", room: "Atrium" },
  { name: "Reception", room: "Main Hall" },
] as const;

export function setUpVenue(gateway: SheetGateway, who: string) {
  return oneAtATime(async () => {
    const list = await gateway.list();
    const titles = list.map((t) => t.title);
    const base = await gateway.read(BASE_TABS);
    if (!isSetUp(base) || !base.has(LOG_TAB)) return stop("Set up your guests first.");
    if (base.has(INDEX_TAB)) return stop("Venue is already set up. Reload the page.");
    for (const s of STARTERS) {
      const problem = nameError(s.name, titles);
      if (problem) return stop(problem);
    }
    const settings = base.get(SETTINGS_TAB)!;
    const { rooms } = readRooms(settings);
    const guests = readGuestData(base).guests.length;
    const used = new Set(list.map((t) => t.sheetId));
    const ops: Op[] = [{ kind: "addTab", tab: INDEX_TAB, headers: INDEX_HEADERS, sheetId: newTabNumber(used) }];
    for (const room of ROOMS) {
      if (rowsWithId(settings, SETTINGS_HEADERS[0]!, roomKey(room)).length === 0) {
        ops.push({ kind: "append", tab: SETTINGS_TAB, values: [roomKey(room), sizeText(rooms[room])] });
      }
    }
    for (const s of STARTERS) {
      const plan = starterPlan(s.name, s.room, rooms[s.room], guests, () => newId("I"));
      ops.push(...createOps(s.name, s.room, plan, new Map(), who, used).ops);
    }
    await gateway.apply(ops);
    return { ok: true } as const;
  });
}

async function open(gateway: SheetGateway) {
  const list = await gateway.list();
  const base = await gateway.read(BASE_TABS);
  const index = base.get(INDEX_TAB);
  if (!isSetUp(base) || !index || !base.has(LOG_TAB)) return null;
  return {
    list,
    base,
    index,
    rows: readIndex(index).rows,
    names: new Map(readGuestData(base).guests.map((g) => [g.id, g.name])),
  };
}

export function createLayout(gateway: SheetGateway, name: string, room: RoomName, plan: Plan, who: string): Promise<LayoutResult> {
  return oneAtATime(async () => {
    const s = await open(gateway);
    if (!s) return stop("Venue needs setup first.");
    const clean = name.trim().replace(/\s+/g, " ");
    const problem = nameError(clean, s.list.map((t) => t.title)) ?? planError(plan);
    if (problem) return stop(problem);
    const { id, ops } = createOps(clean, room, plan, s.names, who, new Set(s.list.map((t) => t.sheetId)));
    await gateway.apply(ops);
    const tab = (await gateway.read([tabTitle(clean)])).get(tabTitle(clean));
    return { ok: true, id, version: tab ? versionOf(tab) : "" };
  });
}

/** Creates a layout from a starter, sized for the room and guest list as they are now. */
export async function createStarter(
  gateway: SheetGateway,
  name: string,
  room: RoomName,
  type: Parameters<typeof starterPlan>[0],
  who: string,
): Promise<LayoutResult> {
  const v = await readVenue(gateway);
  if (v.status !== "ready") return stop("Venue needs setup first.");
  return createLayout(gateway, name, room, starterPlan(type, room, v.rooms[room], v.guests.length, () => newId("I")), who);
}

/**
 * Replaces one layout's tab, only if it still holds what this person opened.
 */
export function saveLayout(gateway: SheetGateway, id: string, base: string, plan: Plan, who: string): Promise<LayoutResult> {
  return oneAtATime(async () => {
    const problem = planError(plan);
    if (problem) return stop(problem);
    const s = await open(gateway);
    const info = s?.rows.find((r) => r.id === id);
    if (!s || !info) return stop("This layout is no longer in the sheet. Save it as a new layout to keep your work.");
    const title = s.list.find((t) => t.sheetId === info.sheetId)?.title;
    const tab = title ? (await gateway.read([title])).get(title) : undefined;
    if (!tab || !title) return stop("This layout's tab was deleted. Save it as a new layout to keep your work.");

    const inOrder = LAYOUT_HEADERS.every((h, n) => tab.cells[0]?.[n]?.value.trim() === h);
    const extra = tab.cells.some((r) => r.slice(LAYOUT_HEADERS.length).some((c) => c.value.trim() || c.formula));
    if (!inOrder || extra) {
      return stop(`The "${title}" tab has moved or extra columns, so the site won't write to it. Save as a new layout.`);
    }
    const version = versionOf(tab);
    if (version !== base) {
      return { ok: false, reason: "conflict", savedBy: info.savedBy, savedAt: info.savedAt, version };
    }
    const { issues } = fromTab(tab);
    if (issues.length) return stop(`${issues[0]} Saving would erase it. Fix it in the sheet, or save as a new layout.`);

    const at = (h: string) => columnOf(s.index, h);
    const tables = plan.items.filter((i) => i.kind === "table").length;
    await gateway.apply([
      { kind: "replaceRows", tab: title, columns: LAYOUT_HEADERS.length, rows: toRows(plan, s.names) },
      { kind: "set", tab: INDEX_TAB, row: info.row, col: at("Saved At (UTC)"), value: new Date().toISOString() },
      { kind: "set", tab: INDEX_TAB, row: info.row, col: at("Saved By"), value: who },
      logOp(who, title, id, "Saved layout", "", `${tables} tables, ${plan.seats.length} guests seated`),
    ]);
    const after = (await gateway.read([title])).get(title);
    const landed = after && JSON.stringify(sorted(fromTab(after).plan)) === JSON.stringify(sorted(roundPlan(plan)));
    return {
      ok: true,
      id,
      version: after ? versionOf(after) : "",
      ...(landed ? {} : { warning: "The sheet was edited at the same moment. Reload to check this layout." }),
    };
  });
}

const roundPlan = (p: Plan): Plan => {
  const n = (v: number) => Math.round(v * 100) / 100;
  return { ...p, items: p.items.map((i) => ({ ...i, x: n(i.x), y: n(i.y), w: n(i.w), d: n(i.d) })) };
};
const sorted = (p: Plan) => ({
  items: p.items.map((i) => [i.id, i.kind, i.label.trim(), i.x, i.y, i.w, i.d, i.rot, i.seats, i.rows]),
  seats: p.seats.map((s) => [s.tableId, s.seat, s.guestId]),
});

export function renameLayout(gateway: SheetGateway, id: string, from: string, name: string, who: string) {
  return oneAtATime(async () => {
    const s = await open(gateway);
    const info = s?.rows.find((r) => r.id === id);
    const title = s?.list.find((t) => t.sheetId === info?.sheetId)?.title;
    if (!s || !info || !title) return stop("That layout is no longer in the sheet.");
    if (info.name !== from) return stop(`It was just renamed to "${info.name}". Reload and try again.`);
    const clean = name.trim().replace(/\s+/g, " ");
    if (clean === info.name) return { ok: true } as const;
    const problem = nameError(clean, s.list.map((t) => t.title).filter((t) => t !== title));
    if (problem) return stop(problem);
    await gateway.apply([
      { kind: "renameTab", tab: title, to: tabTitle(clean) },
      { kind: "set", tab: INDEX_TAB, row: info.row, col: columnOf(s.index, "Name"), value: clean },
      logOp(who, tabTitle(clean), id, "Renamed", info.name, clean),
    ]);
    return { ok: true } as const;
  });
}

/** Hides a layout from the site. Its tab stays in the sheet. */
export function archiveLayout(gateway: SheetGateway, id: string, who: string) {
  return oneAtATime(async () => {
    const s = await open(gateway);
    const info = s?.rows.find((r) => r.id === id);
    if (!s || !info) return stop("That layout is no longer in the sheet.");
    await gateway.apply([
      { kind: "set", tab: INDEX_TAB, row: info.row, col: columnOf(s.index, "Status"), value: "Archived" },
      logOp(who, INDEX_TAB, id, "Status", "Active", "Archived"),
    ]);
    return { ok: true } as const;
  });
}
