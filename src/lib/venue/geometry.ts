import { KINDS, type Item, type Kind, type Plan, type RoomName, type RoomSize } from "./model";

export type Point = { x: number; y: number };
type Side = "top" | "right" | "bottom" | "left";
type Gap = { side: Side; from: number; to: number; label: string };

/**
 * Traced from the venue's drawing. Everything is a fraction of the room, so it
 * rescales when real measurements are entered.
 */
export const ROOM_SHAPES: Record<
  RoomName,
  { size: { w: number; d: number }; gaps: Gap[]; bar: { x: number; y: number; w: number; d: number }; unknown?: Side }
> = {
  "Main Hall": {
    size: { w: 84, d: 36 },
    gaps: [
      { side: "top", from: 0.279, to: 0.454, label: "To the Atrium" },
      { side: "top", from: 0.683, to: 0.821, label: "To the entrance" },
    ],
    bar: { x: 0.868, y: 0.109, w: 0.132, d: 0.762 },
    // The drawing is cut off before this wall.
    unknown: "bottom",
  },
  Atrium: {
    size: { w: 57, d: 26 },
    gaps: [
      { side: "top", from: 0.232, to: 0.408, label: "To the patio" },
      { side: "top", from: 0.607, to: 0.776, label: "To the patio" },
      { side: "right", from: 0.389, to: 0.674, label: "To the entrance" },
      { side: "bottom", from: 0.408, to: 0.665, label: "To the Main Hall" },
    ],
    bar: { x: 0, y: 0.077, w: 0.136, d: 0.734 },
  },
};

export const CHAIR = 1.5;
const CHAIR_PITCH = 1.8;
const ROW_PITCH = 3;
/** Keep this much clear in front of doors. */
const DOOR_CLEARANCE = 3;

export const chairBlock = (seats: number, rows: number) => ({ w: seats * CHAIR_PITCH, d: rows * ROW_PITCH });

/** Chair centers relative to the item's center, before rotation. Seat 1 comes first. */
export function seatSpots(i: Pick<Item, "kind" | "w" | "d" | "seats" | "rows" | "seating">): Point[] {
  if (i.kind === "chairs") {
    return Array.from({ length: i.rows * i.seats }, (_, n) => ({
      x: ((n % i.seats) + 0.5) * (i.w / i.seats) - i.w / 2,
      y: (Math.floor(n / i.seats) + 0.5) * (i.d / i.rows) - i.d / 2,
    }));
  }
  if (i.kind !== "table" || i.seats < 1) return [];
  const along = (count: number, y: number, flip: boolean): Point[] =>
    Array.from({ length: count }, (_, n) => {
      const x = ((n + 0.5) * i.w) / count - i.w / 2;
      return { x: flip ? -x : x, y };
    });
  const edge = i.d / 2 + CHAIR / 2;
  if (i.seating === "One side") return along(i.seats, -edge, false);
  const ends = i.seating === "Sides and ends" ? Math.min(2, i.seats) : 0;
  const sides = i.seats - ends;
  const top = Math.ceil(sides / 2);
  // Clockwise, so neighboring numbers sit next to each other.
  return [
    ...along(top, -edge, false),
    ...(ends > 0 ? [{ x: i.w / 2 + CHAIR / 2, y: 0 }] : []),
    ...along(sides - top, edge, true),
    ...(ends > 1 ? [{ x: -i.w / 2 - CHAIR / 2, y: 0 }] : []),
  ];
}

export function rotate(p: Point, degrees: number): Point {
  const a = (degrees * Math.PI) / 180;
  return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) };
}

/** The floor an item takes up, chairs included. */
export function footprint(i: Item): Point[] {
  let [l, t, r, b] = [-i.w / 2, -i.d / 2, i.w / 2, i.d / 2];
  if (i.kind === "table" && i.seats > 0) {
    t -= CHAIR;
    if (i.seating !== "One side" && i.seats > (i.seating === "Sides and ends" ? 3 : 1)) b += CHAIR;
    if (i.seating === "Sides and ends") {
      r += CHAIR;
      l -= CHAIR;
    }
  }
  return [
    { x: l, y: t },
    { x: r, y: t },
    { x: r, y: b },
    { x: l, y: b },
  ].map((p) => {
    const q = rotate(p, i.rot);
    return { x: q.x + i.x, y: q.y + i.y };
  });
}

const rect = (x: number, y: number, w: number, d: number): Point[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + d },
  { x, y: y + d },
];

/** Separating-axis test. Touching edges don't count as overlapping. */
export function overlaps(a: Point[], b: Point[], slack = 0.05): boolean {
  for (const shape of [a, b]) {
    for (let n = 0; n < shape.length; n++) {
      const p = shape[n]!;
      const q = shape[(n + 1) % shape.length]!;
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      const axis = { x: (p.y - q.y) / len, y: (q.x - p.x) / len };
      const span = (s: Point[]) => {
        const v = s.map((c) => c.x * axis.x + c.y * axis.y);
        return [Math.min(...v), Math.max(...v)] as const;
      };
      const [a0, a1] = span(a);
      const [b0, b1] = span(b);
      if (a1 <= b0 + slack || b1 <= a0 + slack) return false;
    }
  }
  return true;
}

export const barRect = (room: RoomName, size: { w: number; d: number }) => {
  const b = ROOM_SHAPES[room].bar;
  return rect(b.x * size.w, b.y * size.d, b.w * size.w, b.d * size.d);
};

const doorRect = (g: Gap, { w, d }: { w: number; d: number }): Point[] => {
  const c = DOOR_CLEARANCE;
  if (g.side === "top") return rect(g.from * w, 0, (g.to - g.from) * w, c);
  if (g.side === "bottom") return rect(g.from * w, d - c, (g.to - g.from) * w, c);
  if (g.side === "left") return rect(0, g.from * d, c, (g.to - g.from) * d);
  return rect(w - c, g.from * d, c, (g.to - g.from) * d);
};

export type Problem = { ids: string[]; text: string };

export function findProblems(items: Item[], room: RoomName, size: { w: number; d: number }): Problem[] {
  const out: Problem[] = [];
  const shapes = items.map((i) => ({ i, name: i.label || KINDS[i.kind].label, shape: footprint(i) }));
  const bar = barRect(room, size);
  for (const [n, a] of shapes.entries()) {
    if (a.shape.some((p) => p.x < -0.05 || p.y < -0.05 || p.x > size.w + 0.05 || p.y > size.d + 0.05)) {
      out.push({ ids: [a.i.id], text: `${a.name} goes past the wall.` });
    }
    if (overlaps(a.shape, bar)) out.push({ ids: [a.i.id], text: `${a.name} overlaps the venue's bar.` });
    for (const g of ROOM_SHAPES[room].gaps) {
      if (overlaps(a.shape, doorRect(g, size))) {
        out.push({ ids: [a.i.id], text: `${a.name} is in the way of the opening ${g.label.toLowerCase()}.` });
      }
    }
    if (a.i.kind === "table" && a.i.seats > 0) {
      const ends = a.i.seating === "Sides and ends" ? 2 : 0;
      const perSide = a.i.seating === "One side" ? a.i.seats : Math.ceil((a.i.seats - ends) / 2);
      if (perSide > 0 && a.i.w / perSide < 1.75) {
        out.push({ ids: [a.i.id], text: `${a.name} is tight: under 21 inches per person.` });
      }
    }
    for (const b of shapes.slice(n + 1)) {
      if (overlaps(a.shape, b.shape)) {
        out.push({ ids: [a.i.id, b.i.id], text: `${a.name} and ${b.name} overlap, counting chairs.` });
      }
    }
  }
  return out;
}

export function makeItem(id: string, kind: Kind, label: string, x: number, y: number, extra: Partial<Item> = {}): Item {
  const base: Item = {
    id,
    kind,
    label,
    x,
    y,
    w: KINDS[kind].w,
    d: KINDS[kind].d,
    rot: 0,
    seats: kind === "table" ? 8 : kind === "chairs" ? 7 : 0,
    rows: kind === "chairs" ? 5 : 0,
    seating: "Both sides",
    ...extra,
  };
  return base.kind === "chairs" ? { ...base, ...chairBlock(base.seats, base.rows) } : base;
}

/** The first clear spot with an aisle around it, or null when the room is full. */
export function findSpot(item: Item, items: Item[], room: RoomName, size: { w: number; d: number }, aisle = 2): Point | null {
  const roomy = (i: Item) => ({ ...i, w: i.w + aisle, d: i.d + aisle });
  const others = items.map(footprint);
  const bar = barRect(room, size);
  const doors = ROOM_SHAPES[room].gaps.map((g) => doorRect(g, size));
  for (let y = 1; y < size.d; y += 0.5) {
    for (let x = 1; x < size.w; x += 0.5) {
      const shape = footprint({ ...item, x, y });
      if (shape.some((p) => p.x < 0.5 || p.y < 0.5 || p.x > size.w - 0.5 || p.y > size.d - 0.5)) continue;
      const wide = footprint(roomy({ ...item, x, y }));
      if ([bar, ...doors].some((o) => overlaps(shape, o)) || others.some((o) => overlaps(wide, o))) continue;
      return { x, y };
    }
  }
  return null;
}

export const nextTableNumber = (items: Item[]) =>
  1 + Math.max(0, ...items.map((i) => Number(/^Table (\d+)$/.exec(i.label)?.[1] ?? 0)));

/** A starting point to drag around, not a recommendation. */
export function starterPlan(
  type: "Ceremony" | "Cocktail hour" | "Reception" | "Empty",
  room: RoomName,
  size: { w: number; d: number },
  guests: number,
  id: () => string,
): Plan {
  const items: Item[] = [];
  const mid = size.d / 2;
  if (type === "Ceremony") {
    items.push(makeItem(id(), "altar", "Altar", 4, mid, { rot: 90 }));
    const seats = Math.max(2, Math.min(7, Math.floor((size.d - 5 - 2 * (DOOR_CLEARANCE + 0.25)) / 2 / CHAIR_PITCH)));
    const rows = Math.max(1, Math.ceil(guests / 2 / seats));
    const block = chairBlock(seats, rows);
    for (const [n, side] of [-1, 1].entries()) {
      items.push(
        makeItem(id(), "chairs", n ? "Right side" : "Left side", 10 + block.d / 2, mid + side * (block.w / 2 + 2.5), {
          seats,
          rows,
          rot: 270,
        }),
      );
    }
  }
  const add = (item: Item) => {
    const spot = findSpot(item, items, room, size);
    if (spot) items.push({ ...item, ...spot });
    return Boolean(spot);
  };
  if (type === "Reception") {
    add(makeItem(id(), "dj", "DJ", 0, 0));
    for (let n = 1; n <= Math.ceil(guests / 8); n++) if (!add(makeItem(id(), "table", `Table ${n}`, 0, 0))) break;
  }
  if (type === "Cocktail hour") {
    // Dancing is here too, in the middle of the space the bar leaves free.
    const bar = ROOM_SHAPES[room].bar;
    const [from, to] = bar.x === 0 ? [bar.w, 1] : [0, bar.x];
    items.push(makeItem(id(), "dance", "Dance floor", Math.round(size.w * (from + to)) / 2, mid));
    for (let n = 1; n <= Math.min(12, Math.ceil(guests / 10)); n++) {
      const item = makeItem(id(), "cocktail", `Cocktail ${n}`, 0, 0);
      const spot = findSpot(item, items, room, size, 5);
      if (!spot) break;
      items.push({ ...item, ...spot });
    }
  }
  return { items, seats: [] };
}

export const sizeText = (r: Pick<RoomSize, "w" | "d" | "measured">) =>
  `${r.w} x ${r.d} ft${r.measured ? "" : ", approximate"}`;
