import { beforeEach, describe, expect, it } from "vitest";
import { GUEST_TAB, SETTINGS_TAB } from "@/lib/guests/model";
import { rawSampleTabs } from "@/lib/guests/sample";
import { applySetup, planSetup, SETUP_TABS } from "@/lib/guests/setup";
import { newId } from "@/lib/ids";
import { GoogleSheetGateway } from "@/lib/sheet/google";
import { MemoryGateway } from "@/lib/sheet/memory";
import { columnOf, type Op } from "@/lib/sheet/types";
import { findProblems, footprint, makeItem, overlaps, seatSpots, starterPlan } from "@/lib/venue/geometry";
import { assign, dropLostSeats, planError, stats, type Layout, type Plan } from "@/lib/venue/model";
import { archiveLayout, createLayout, INDEX_TAB, readVenue, renameLayout, saveLayout, setUpVenue } from "@/lib/venue/store";

const HALL = { w: 84, d: 36 };
const table = (id: string, x: number, y: number, extra = {}) => makeItem(`I-${id}`, "table", `Table ${id}`, x, y, extra);
let gw: MemoryGateway;
const ready = async () => {
  const v = await readVenue(gw);
  if (v.status !== "ready") throw new Error(v.status);
  return v;
};
const layout = async (name: string): Promise<Layout> => (await ready()).layouts.find((l) => l.name === name)!;
const move = (p: Plan): Plan => ({ ...p, items: p.items.map((i, n) => (n ? i : { ...i, x: i.x + 1.5 })) });

beforeEach(async () => {
  gw = new MemoryGateway(rawSampleTabs());
  const p = planSetup(await gw.read(SETUP_TABS));
  await applySetup(gw, Object.fromEntries(p.matches.map((m) => [m.row, m.householdRow])), p.fingerprint, "T");
  expect(await setUpVenue(gw, "T")).toEqual({ ok: true });
});

describe("geometry", () => {
  it("draws every seat, evenly on both sides", () => {
    for (const seating of ["Both sides", "Sides and ends", "One side"] as const) {
      for (const seats of [0, 1, 2, 3, 7, 8, 12]) expect(seatSpots(table("AAAAAA", 0, 0, { seats, seating }))).toHaveLength(seats);
    }
    expect(seatSpots(table("AAAAAA", 0, 0)).filter((p) => p.y < 0)).toHaveLength(4);
  });
  it("counts chairs and rotation when checking overlaps", () => {
    const a = table("AAAAAA", 20, 20);
    expect(overlaps(footprint(a), footprint(table("BBBBBB", 20, 25.5)))).toBe(false);
    expect(overlaps(footprint(a), footprint(table("BBBBBB", 20, 25)))).toBe(true);
    expect(overlaps(footprint(a), footprint(table("BBBBBB", 27, 20)))).toBe(true);
    expect(overlaps(footprint(a), footprint(table("BBBBBB", 27, 20, { rot: 90 })))).toBe(false);
  });
  it("reports walls, the bar, doorways and tight seating", () => {
    const say = (i: Parameters<typeof findProblems>[0][number]) => findProblems([i], "Main Hall", HALL).map((p) => p.text).join();
    expect(say(table("AAAAAA", 30, 18))).toBe("");
    expect(say(table("AAAAAA", 2, 18))).toContain("wall");
    expect(say(table("AAAAAA", 78, 18))).toContain("bar");
    expect(say(table("AAAAAA", 30, 3))).toContain("to the atrium");
    expect(say(table("AAAAAA", 30, 18, { seats: 12 }))).toContain("tight");
  });
  it("starts each layout without problems, at either room size", () => {
    for (const size of [HALL, { w: 60, d: 45 }]) {
      for (const type of ["Reception", "Ceremony"] as const) {
        const plan = starterPlan(type, "Main Hall", size, 100, () => newId("I"));
        expect(plan.items.length).toBeGreaterThan(2);
        expect(findProblems(plan.items, "Main Hall", size)).toEqual([]);
        expect(planError(plan)).toBeNull();
      }
    }
    const has = (p: Plan) => p.items.some((i) => i.kind === "dance");
    const atrium = starterPlan("Cocktail hour", "Atrium", { w: 57, d: 26 }, 125, () => newId("I"));
    expect(findProblems(atrium.items, "Atrium", { w: 57, d: 26 })).toEqual([]);
    expect(atrium.items.filter((i) => i.kind === "cocktail")).toHaveLength(12);
    expect(has(atrium)).toBe(true);
    expect(has(starterPlan("Reception", "Main Hall", HALL, 125, () => newId("I")))).toBe(false);
    expect(starterPlan("Ceremony", "Main Hall", HALL, 125, () => newId("I")).items.filter((i) => i.kind === "chairs").reduce((t, i) => t + i.seats * i.rows, 0)).toBeGreaterThanOrEqual(125);
  });
});

describe("seating", () => {
  const plan: Plan = { items: [table("AAAAAA", 20, 20, { seats: 3 }), table("BBBBBB", 40, 20)], seats: [] };
  const [a, b] = plan.items as [Plan["items"][0], Plan["items"][0]];
  it("fills open seats and reports who didn't fit", () => {
    const r = assign(plan, a, ["1", "2", "3", "4"], 2);
    expect(r.left).toEqual(["4"]);
    expect(r.plan.seats.map((s) => [s.guestId, s.seat])).toEqual([["1", 2], ["2", 3], ["3", 1]]);
    expect(planError(r.plan)).toBeNull();
  });
  it("moves a seated guest, or swaps two", () => {
    const one = assign(assign(plan, a, ["1"]).plan, b, ["2"]).plan;
    expect(assign(one, b, ["1"], 5).plan.seats).toHaveLength(2);
    const swapped = assign(one, b, ["1"], 1).plan.seats;
    expect(swapped.find((s) => s.guestId === "1")!.tableId).toBe(b.id);
    expect(swapped.find((s) => s.guestId === "2")!.tableId).toBe(a.id);
  });
  it("keeps a guest's old seat when the new table is full", () => {
    const full = assign(assign(plan, a, ["1", "2", "3"]).plan, b, ["4"]).plan;
    const r = assign(full, a, ["4", "9"]);
    expect(r.left).toEqual(["4", "9"]);
    expect(r.plan.seats.find((s) => s.guestId === "4")!.tableId).toBe(b.id);
  });
  it("frees seats when a table shrinks or goes away", () => {
    const full = assign(plan, a, ["1", "2", "3"]).plan;
    expect(dropLostSeats({ ...full, items: [{ ...a, seats: 2 }, b] }).seats).toHaveLength(2);
    expect(dropLostSeats({ ...full, items: [b] }).seats).toEqual([]);
  });
  it("rejects double bookings", () => {
    const seat = { tableId: a.id, seat: 1, guestId: "1" };
    expect(planError({ ...plan, seats: [seat, { ...seat, guestId: "2" }] })).toBeTruthy();
    expect(planError({ ...plan, seats: [seat, { ...seat, seat: 2 }] })).toBeTruthy();
    expect(planError({ ...plan, seats: [{ ...seat, seat: 4 }] })).toBeTruthy();
    expect(planError({ ...plan, items: [{ ...a, w: NaN }] })).toBeTruthy();
  });
});

describe("layout tabs", () => {
  it("creates three layouts, each in its own tab, touching nothing else", async () => {
    const v = await ready();
    expect(v.layouts.map((l) => [l.name, l.room, l.issues])).toEqual([
      ["Ceremony", "Main Hall", []],
      ["Cocktail hour", "Atrium", []],
      ["Reception", "Main Hall", []],
    ]);
    expect(v.issues).toEqual([]);
    expect(v.rooms["Main Hall"].measured).toBe(false);
  });
  it("saves and reads back the same plan, and shrinking leaves no old rows", async () => {
    const l = await layout("Reception");
    const guests = (await ready()).guests.slice(0, 3).map((g) => g.id);
    const t = l.plan.items.find((i) => i.kind === "table")!;
    const plan = move(assign(l.plan, t, guests).plan);
    const r = await saveLayout(gw, l.id, l.version, plan, "T");
    expect(r).toMatchObject({ ok: true });
    expect(r).not.toHaveProperty("warning");
    const back = await layout("Reception");
    expect(back.plan).toEqual(plan);
    const small = { items: plan.items.slice(0, 1), seats: [] };
    await saveLayout(gw, l.id, back.version, small, "T");
    expect((await layout("Reception")).plan).toEqual(small);
  });
  it("refuses to overwrite a newer save or an edit made in the sheet", async () => {
    const l = await layout("Reception");
    expect((await saveLayout(gw, l.id, l.version, move(l.plan), "A")).ok).toBe(true);
    const second = await saveLayout(gw, l.id, l.version, { items: [], seats: [] }, "B");
    expect(second).toMatchObject({ reason: "conflict", savedBy: "A" });
    expect((await layout("Reception")).plan).toEqual(move(l.plan));
    const now = await layout("Reception");
    const t = gw.tabs.get("Layout - Reception")!;
    t.cells[1]![columnOf(t, "X (ft)")] = { value: "9", num: 9 };
    expect(await saveLayout(gw, l.id, now.version, l.plan, "A")).toMatchObject({ reason: "conflict" });
  });
  it("won't erase rows, formulas or extra columns it doesn't understand", async () => {
    const t = () => gw.tabs.get("Layout - Reception")!;
    t().cells.push([{ value: "note to self" }]);
    let l = await layout("Reception");
    expect(l.issues).toHaveLength(1);
    expect(await saveLayout(gw, l.id, l.version, l.plan, "T")).toMatchObject({ reason: "blocked" });
    t().cells.pop();
    t().cells[1]![15] = { value: "my note" };
    l = await layout("Reception");
    expect(await saveLayout(gw, l.id, l.version, l.plan, "T")).toMatchObject({ reason: "blocked" });
    t().cells[1]!.length = 15;
    t().cells[1]![7] = { value: "5", num: 5, formula: "=2+3" };
    l = await layout("Reception");
    expect(await saveLayout(gw, l.id, l.version, l.plan, "T")).toMatchObject({ reason: "blocked" });
  });
  it("keeps seats with the right person after the guest list is sorted, and flags declines", async () => {
    const l = await layout("Reception");
    const v = await ready();
    const g = v.guests.find((x) => x.name === "Yusuf Kaplan")!;
    const t = l.plan.items.find((i) => i.kind === "table")!;
    await saveLayout(gw, l.id, l.version, assign(l.plan, t, [g.id]).plan, "T");
    const tab = gw.tabs.get(GUEST_TAB)!;
    tab.cells = [tab.cells[0]!, ...tab.cells.slice(1).reverse()];
    const row = tab.cells.find((r) => r[0]!.value === "Yusuf Kaplan")!;
    row[columnOf(tab, "RSVP")] = { value: "Declined" };
    const after = await ready();
    const s = stats(after.layouts.find((x) => x.id === l.id)!.plan, after.guests);
    expect(s.stale.map((x) => after.guests.find((y) => y.id === x.guestId)?.name)).toEqual(["Yusuf Kaplan"]);
  });
  it("copies, renames, archives, and still finds a tab renamed in the sheet", async () => {
    const l = await layout("Reception");
    expect(await createLayout(gw, "reception", "Main Hall", l.plan, "T")).toMatchObject({ reason: "blocked" });
    expect((await createLayout(gw, "Reception B", "Main Hall", l.plan, "T")).ok).toBe(true);
    expect((await layout("Reception B")).plan).toEqual(l.plan);
    expect(await renameLayout(gw, l.id, "Reception", "Long tables", "T")).toEqual({ ok: true });
    expect(gw.tabs.has("Layout - Long tables")).toBe(true);
    await gw.apply([{ kind: "renameTab", tab: "Layout - Long tables", to: "Whatever" }]);
    expect((await layout("Long tables")).plan).toEqual(l.plan);
    await archiveLayout(gw, l.id, "T");
    expect(await layout("Long tables")).toBeUndefined();
    expect(gw.tabs.has("Whatever")).toBe(true);
    expect(gw.tabs.get(INDEX_TAB)!.cells).toHaveLength(5);
  });
  it("reads real room sizes and explains ones it can't", async () => {
    const s = gw.tabs.get(SETTINGS_TAB)!;
    const row = s.cells.find((r) => r[0]!.value === "Main Hall size")!;
    row[1] = { value: "72.5 x 40 ft" };
    expect((await ready()).rooms["Main Hall"]).toMatchObject({ w: 72.5, d: 40, measured: true });
    row[1] = { value: "big" };
    expect((await ready()).issues).toHaveLength(1);
  });
  it("sends one Google request that clears leftovers", async () => {
    const sent: any[] = [];
    const fake = async (_: string, init?: any) => {
      if (init) sent.push(...init.data.requests);
      return { sheets: [{ properties: { sheetId: 5, title: "L", gridProperties: { rowCount: 3, columnCount: 2 } } }] };
    };
    const ops: Op[] = [
      { kind: "replaceRows", tab: "L", columns: 2, rows: [["a", 1], ["b", 2], ["c", 3]] },
      { kind: "renameTab", tab: "L", to: "M" },
      { kind: "set", tab: "M", row: 0, col: 0, value: "x" },
      { kind: "addTab", tab: "N", headers: ["h"], sheetId: 77 },
    ];
    await new GoogleSheetGateway(fake as never).apply(ops);
    expect(sent[0].appendDimension).toEqual({ sheetId: 5, dimension: "ROWS", length: 1 });
    expect(sent[1].updateCells.range).toEqual({ sheetId: 5, startRowIndex: 1, endRowIndex: 4, startColumnIndex: 0, endColumnIndex: 2 });
    expect(sent[2].updateSheetProperties).toMatchObject({ properties: { sheetId: 5, title: "M" } });
    expect(sent[3].updateCells.start.sheetId).toBe(5);
    expect(sent[4].addSheet.properties.sheetId).toBe(77);
  });
});
