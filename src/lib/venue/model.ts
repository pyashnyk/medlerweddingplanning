import { cellAt, columnOf, exact, type CellInput, type Tab } from "../sheet/types";

export const ROOMS = ["Main Hall", "Atrium"] as const;
export type RoomName = (typeof ROOMS)[number];

export const KINDS = {
  table: { label: "Table", w: 8, d: 2.5 },
  chairs: { label: "Chair rows", w: 12, d: 15 },
  cocktail: { label: "Cocktail table", w: 2.5, d: 2.5 },
  dance: { label: "Dance floor", w: 15, d: 15 },
  dj: { label: "DJ", w: 6, d: 3 },
  bar: { label: "Extra bar", w: 8, d: 3 },
  altar: { label: "Altar or arch", w: 8, d: 3 },
  cake: { label: "Cake table", w: 3, d: 3 },
  gifts: { label: "Gift table", w: 6, d: 2.5 },
  food: { label: "Food station", w: 8, d: 2.5 },
  photo: { label: "Photo booth", w: 8, d: 8 },
  other: { label: "Other", w: 4, d: 4 },
} as const;
export type Kind = keyof typeof KINDS;
/** Where chairs go around a table. */
export const SEATINGS = ["Both sides", "Sides and ends", "One side"] as const;
export type Seating = (typeof SEATINGS)[number];

/** Positions are the item's center, in feet from the room's top-left corner. */
export type Item = {
  id: string;
  kind: Kind;
  label: string;
  x: number;
  y: number;
  w: number;
  d: number;
  rot: number;
  /** Chairs at a table, or in each row of a block of chairs. */
  seats: number;
  rows: number;
  seating: Seating;
};
export type Seat = { tableId: string; seat: number; guestId: string };
export type Plan = { items: Item[]; seats: Seat[] };
export type RoomSize = { w: number; d: number; measured: boolean; exact: string };
export type LayoutInfo = { id: string; name: string; room: RoomName; savedAt: string; savedBy: string };
export type Layout = LayoutInfo & {
  plan: Plan;
  /** Changes whenever the tab does, whoever changed it. */
  version: string;
  issues: string[];
};
export type SeatGuest = {
  id: string;
  name: string;
  household: string;
  status: "Attending" | "Pending" | "Declined";
};

export const LAYOUT_HEADERS = [
  "Row ID",
  "Type",
  "Label",
  "Table ID",
  "Seat",
  "Guest ID",
  "Guest Name",
  "X (ft)",
  "Y (ft)",
  "Width (ft)",
  "Depth (ft)",
  "Rotation",
  "Seats",
  "Rows",
  "Seating",
];
const SEAT_TYPE = "Seat";
export const MAX_ROWS = 900;

const round = (n: number) => Math.round(n * 100) / 100;

export function toRows(plan: Plan, names: Map<string, string>): CellInput[][] {
  return [
    ...plan.items.map((i): CellInput[] => [
      i.id,
      KINDS[i.kind].label,
      i.label,
      "",
      "",
      "",
      "",
      round(i.x),
      round(i.y),
      round(i.w),
      round(i.d),
      i.rot,
      i.seats,
      i.rows,
      i.kind === "table" ? i.seating : "",
    ]),
    ...plan.seats.map((s): CellInput[] => [
      `${s.tableId}:${s.seat}`,
      SEAT_TYPE,
      plan.items.find((i) => i.id === s.tableId)?.label ?? "",
      s.tableId,
      s.seat,
      s.guestId,
      names.get(s.guestId) ?? "",
      ...Array<string>(8).fill(""),
    ]),
  ];
}

/** Reads a layout tab. Anything unclear becomes an issue rather than a guess. */
export function fromTab(tab: Tab): { plan: Plan; issues: string[] } {
  const issues: string[] = [];
  const items: Item[] = [];
  const seats: Seat[] = [];
  const at = (r: number, h: string) => {
    const col = columnOf(tab, h);
    return col < 0 ? { value: "" } : cellAt(tab, r, col);
  };
  const kinds = new Map(Object.entries(KINDS).map(([k, v]) => [v.label.toLowerCase(), k as Kind]));
  for (const h of LAYOUT_HEADERS) if (columnOf(tab, h) < 0) issues.push(`The "${h}" column is missing.`);
  if (issues.length) return { plan: { items, seats }, issues };

  for (let r = 1; r < tab.cells.length; r++) {
    if (!tab.cells[r]!.some((c) => c.value.trim() || c.formula)) continue;
    if (tab.cells[r]!.some((c) => c.formula)) {
      issues.push(`Row ${r + 1} has a formula.`);
      continue;
    }
    const type = at(r, "Type").value.trim().toLowerCase();
    if (type === SEAT_TYPE.toLowerCase()) {
      seats.push({
        tableId: at(r, "Table ID").value.trim(),
        seat: at(r, "Seat").num ?? NaN,
        guestId: at(r, "Guest ID").value.trim(),
      });
      continue;
    }
    const kind = kinds.get(type);
    const num = (h: string) => at(r, h).num ?? NaN;
    const item: Item = {
      id: at(r, "Row ID").value.trim(),
      kind: kind ?? "other",
      label: at(r, "Label").value,
      x: num("X (ft)"),
      y: num("Y (ft)"),
      w: num("Width (ft)"),
      d: num("Depth (ft)"),
      rot: num("Rotation"),
      seats: num("Seats"),
      rows: num("Rows"),
      seating: SEATINGS.find((s) => s === at(r, "Seating").value.trim()) ?? "Both sides",
    };
    if (!kind || !isItem(item)) issues.push(`Row ${r + 1} isn't a valid item.`);
    else items.push(item);
  }
  const plan = { items, seats };
  const problem = issues.length ? null : planError(plan);
  if (problem) issues.push(problem);
  return { plan, issues };
}

const between = (n: unknown, min: number, max: number) =>
  typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
const whole = (n: unknown, min: number, max: number) => between(n, min, max) && Number.isInteger(n);
export const ITEM_ID = /^I-[A-Z0-9]{6,12}$/;

export function isItem(i: Item): boolean {
  return (
    typeof i?.id === "string" &&
    ITEM_ID.test(i.id) &&
    Object.hasOwn(KINDS, i.kind) &&
    typeof i.label === "string" &&
    i.label.length <= 60 &&
    between(i.x, -100, 600) &&
    between(i.y, -100, 600) &&
    between(i.w, 0.5, 300) &&
    between(i.d, 0.5, 300) &&
    between(i.rot, 0, 359.99) &&
    whole(i.seats, 0, 40) &&
    whole(i.rows, 0, 60) &&
    SEATINGS.includes(i.seating)
  );
}

/** Null when the plan is consistent. Used on the server before anything is written. */
export function planError(plan: Plan): string | null {
  if (!Array.isArray(plan?.items) || !Array.isArray(plan.seats)) return "The layout isn't valid.";
  if (plan.items.length + plan.seats.length > MAX_ROWS) return "The layout has too many items.";
  if (!plan.items.every(isItem)) return "An item has a size or position that isn't valid.";
  const tables = new Map(plan.items.filter((i) => i.kind === "table").map((i) => [i.id, i]));
  if (new Set(plan.items.map((i) => i.id)).size !== plan.items.length) return "Two items have the same ID.";
  const taken = new Set<string>();
  const guests = new Set<string>();
  for (const s of plan.seats) {
    const table = tables.get(s?.tableId);
    if (!table || !whole(s.seat, 1, table.seats)) return "A guest is in a seat that doesn't exist.";
    if (typeof s.guestId !== "string" || !s.guestId || s.guestId.length > 40) return "A seat has no guest.";
    if (taken.has(`${s.tableId}:${s.seat}`)) return "Two guests are in the same seat.";
    if (guests.has(s.guestId)) return "A guest is in two seats.";
    taken.add(`${s.tableId}:${s.seat}`);
    guests.add(s.guestId);
  }
  return null;
}

/** The site's columns as plain text, ignoring blank rows and trailing blanks. */
export function tabContent(tab: Tab): string {
  const cols = LAYOUT_HEADERS.map((h) => columnOf(tab, h));
  const rows = tab.cells.map((_, r) =>
    cols.map((c) => {
      const cell = c < 0 ? { value: "" } : cellAt(tab, r, c);
      return "formula" in cell && cell.formula ? cell.formula : exact(cell);
    }),
  );
  return JSON.stringify(rows.filter((r) => r.some(Boolean)));
}

export const seatTotal = (i: Item) => (i.kind === "table" ? i.seats : i.kind === "chairs" ? i.seats * i.rows : 0);

export function stats(plan: Plan, guests: SeatGuest[]) {
  const seated = new Set(plan.seats.map((s) => s.guestId));
  const tables = plan.items.filter((i) => i.kind === "table");
  const byId = new Map(guests.map((g) => [g.id, g]));
  const tableSeats = tables.reduce((t, i) => t + i.seats, 0);
  return {
    tables: tables.length,
    tableSeats,
    chairs: plan.items.filter((i) => i.kind === "chairs").reduce((t, i) => t + seatTotal(i), 0),
    seated: plan.seats.length,
    open: tableSeats - plan.seats.length,
    unseated: guests.filter((g) => g.status === "Attending" && !seated.has(g.id)),
    /** Seated, but declined or no longer on the guest list. */
    stale: plan.seats.filter((s) => (byId.get(s.guestId)?.status ?? "Declined") === "Declined"),
  };
}
export type Stats = ReturnType<typeof stats>;

/**
 * Puts guests in open seats, starting at `from`. A guest already seated moves.
 * One seated guest dropped on an occupied seat swaps with whoever is there.
 */
export function assign(plan: Plan, table: Item, guestIds: string[], from?: number): { plan: Plan; left: string[] } {
  const moving = new Set(guestIds);
  if (from !== undefined && guestIds.length === 1) {
    const there = plan.seats.find((s) => s.tableId === table.id && s.seat === from);
    const mine = plan.seats.find((s) => s.guestId === guestIds[0]);
    if (there && mine && there !== mine) {
      return {
        plan: {
          ...plan,
          seats: plan.seats.map((s) =>
            s === there ? { ...s, guestId: mine.guestId } : s === mine ? { ...s, guestId: there.guestId } : s,
          ),
        },
        left: [],
      };
    }
  }
  const kept = plan.seats.filter((s) => !moving.has(s.guestId));
  const taken = new Set(kept.filter((s) => s.tableId === table.id).map((s) => s.seat));
  const start = from ?? 1;
  const open = Array.from({ length: table.seats }, (_, i) => ((start - 1 + i) % table.seats) + 1).filter(
    (n) => !taken.has(n),
  );
  const added = guestIds.slice(0, open.length).map((guestId, i) => ({ tableId: table.id, seat: open[i]!, guestId }));
  const left = guestIds.slice(open.length);
  const stay = plan.seats.filter((s) => left.includes(s.guestId));
  return { plan: { ...plan, seats: [...kept, ...stay, ...added] }, left };
}

/** Drops guests whose seat no longer exists after a table shrinks or goes away. */
export function dropLostSeats(plan: Plan): Plan {
  const size = new Map(plan.items.filter((i) => i.kind === "table").map((i) => [i.id, i.seats]));
  return { ...plan, seats: plan.seats.filter((s) => s.seat <= (size.get(s.tableId) ?? 0)) };
}
