import { beforeEach, describe, expect, it } from "vitest";
import { nowAndNext } from "@/lib/day/clock";
import { findFlags, fitTimes, LISTS, orderBetween, safeLink, type DayEvent } from "@/lib/day/model";
import { addRow, readWeddingDay, saveRows, setUpDay } from "@/lib/day/store";
import { SETTINGS_TAB } from "@/lib/guests/model";
import { rawSampleTabs } from "@/lib/guests/sample";
import { applySetup, planSetup, SETUP_TABS } from "@/lib/guests/setup";
import { GoogleSheetGateway } from "@/lib/sheet/google";
import { MemoryGateway } from "@/lib/sheet/memory";
import { columnOf } from "@/lib/sheet/types";
import { formatTime, fromInput, readTime, toFraction } from "@/lib/times";

let gw: MemoryGateway;
const ready = async () => {
  const d = await readWeddingDay(gw);
  if (d.status !== "ready") throw new Error(d.status);
  return d;
};
const event = async (title: string) => (await ready()).events.find((e) => e.title === title)!;
const edit = (e: DayEvent, field: string, to: string) => ({ id: e.id, field, from: e.f[field]!.exact, to });
const ev = (title: string, start: string | null, minutes: number | null, extra: Partial<DayEvent> = {}): DayEvent => ({
  id: title,
  order: 0,
  f: {},
  part: "Reception",
  title,
  start: start ? fromInput(start) : null,
  minutes,
  location: "",
  person: "",
  overlapOk: false,
  notes: "",
  ...extra,
});

beforeEach(async () => {
  gw = new MemoryGateway(rawSampleTabs());
  const p = planSetup(await gw.read(SETUP_TABS));
  await applySetup(gw, Object.fromEntries(p.matches.map((m) => [m.row, m.householdRow])), p.fingerprint, "T");
  expect(await setUpDay(gw, { date: "2027-05-01", place: "Somewhere", ceremony: "16:30" }, "T")).toEqual({ ok: true });
});

describe("times", () => {
  it("reads what people type, and what Google stores", () => {
    expect(["4:30 PM", "4:30pm", "4 p.m.", "16:30"].map((value) => readTime({ value }))).toEqual([990, 990, 960, 990]);
    expect(readTime({ value: "", num: 0.6875 })).toBe(990);
    for (const value of ["", "soon", "25:00", "13 PM"]) expect(readTime({ value })).toBeNull();
  });
  it("puts 12:30 AM after 11 PM", () => {
    expect(fromInput("00:30")!).toBeGreaterThan(fromInput("23:00")!);
    expect(formatTime(fromInput("00:30")!)).toBe("12:30 AM");
    expect(toFraction(fromInput("00:30")!)).toBeLessThan(1);
    expect(readTime({ value: "", num: toFraction(fromInput("00:30")!) })).toBe(fromInput("00:30"));
  });
});

describe("flags", () => {
  const flags = (...e: DayEvent[]) => findFlags(e).map((f) => [f.level, f.text]);
  it("finds overlaps, and is firmer about the same person or place", () => {
    expect(flags(ev("A", "17:00", 60), ev("B", "17:30", 60))).toEqual([["overlap", "A and B overlap from 5:30 PM to 6:00 PM."]]);
    expect(flags(ev("A", "17:00", 60, { person: "Kim & Lee" }), ev("B", "17:30", 60, { person: "lee" }))[0]).toEqual([
      "clash",
      "A and B overlap from 5:30 PM to 6:00 PM, and both need Lee.",
    ]);
    expect(flags(ev("A", "17:00", 60, { location: "Hall" }), ev("B", "17:30", 5, { location: "hall" }))[0]![0]).toBe("clash");
  });
  it("allows back-to-back, approved, unlengthed and untimed events", () => {
    expect(flags(ev("A", "17:00", 60), ev("B", "18:00", 60))).toEqual([]);
    expect(flags(ev("A", "17:00", 60, { overlapOk: true }), ev("B", "17:30", 60))).toEqual([]);
    expect(flags(ev("A", "17:00", 60), ev("B", "17:30", null), ev("C", null, 60))).toEqual([]);
  });
  it("catches overlaps across midnight and events out of order", () => {
    expect(flags(ev("A", "23:30", 90), ev("B", "00:30", 30))[0]![1]).toContain("12:30 AM to 1:00 AM");
    expect(flags(ev("A", "18:00", 30), ev("B", "17:00", 30))).toEqual([["order", "B (5:00 PM) is listed after A (6:00 PM)."]]);
    expect(fitTimes([ev("A", "18:00", 30), ev("X", null, 5), ev("B", "17:00", 30)])).toEqual([
      { id: "A", start: 1020 },
      { id: "B", start: 1050 },
    ]);
  });
  it("knows what's on now and next", () => {
    const list = [ev("A", "17:00", 30), ev("B", "18:00", null), ev("C", "19:00", 60)];
    const at = (t: string) => Object.values(nowAndNext(list, fromInput(t)!)).map((e) => e?.title ?? null);
    expect(at("16:00")).toEqual([null, "A"]);
    expect(at("17:10")).toEqual(["A", "B"]);
    expect(at("17:45")).toEqual([null, "B"]);
    expect(at("18:45")).toEqual(["B", "C"]);
    expect(at("20:30")).toEqual(["B", null]);
  });
});

describe("wedding day tabs", () => {
  it("starts with only the ceremony timed, and links music to events", async () => {
    const d = await ready();
    expect(d.events.filter((e) => e.start !== null).map((e) => [e.title, e.start])).toEqual([["Ceremony begins", 990]]);
    expect(d.music.every((m) => d.events.some((e) => e.id === m.eventId))).toBe(true);
    expect(d.info).toMatchObject({ date: "2027-05-01", place: "Somewhere" });
    expect(d.issues).toEqual([]);
    expect((await setUpDay(gw, { date: "2027-05-01", place: "", ceremony: "16:30" }, "T")).ok).toBe(false);
  });
  it("reorders by changing one cell", async () => {
    const d = await ready();
    const [a, b, c] = d.events.filter((e) => e.part === "Reception") as [DayEvent, DayEvent, DayEvent];
    const to = String(orderBetween(b.order, c.order));
    expect(await saveRows(gw, "event", [edit(a, "order", to)], "T")).toEqual({ ok: true });
    const after = (await ready()).events.filter((e) => e.part === "Reception");
    expect(after.slice(0, 3).map((e) => e.id)).toEqual([b.id, a.id, c.id]);
  });
  it("saves times and lengths, and survives the sheet being sorted", async () => {
    const e = await event("Dinner");
    const tab = gw.tabs.get(LISTS.event.tab)!;
    tab.cells = [tab.cells[0]!, ...tab.cells.slice(1).reverse()];
    expect(await saveRows(gw, "event", [edit(e, "start", "18:20"), edit(e, "minutes", "75")], "T")).toEqual({ ok: true });
    expect(await event("Dinner")).toMatchObject({ start: 1100, minutes: 75 });
  });
  it("warns about newer changes and leaves formulas alone", async () => {
    const e = await event("Dinner");
    const tab = gw.tabs.get(LISTS.event.tab)!;
    const row = tab.cells.find((r) => r[0]!.value === e.id)!;
    row[columnOf(tab, "Start Time")] = { value: "7:00 PM", num: 19 / 24 };
    expect(await saveRows(gw, "event", [edit(e, "start", "18:00")], "T")).toMatchObject({
      reason: "conflict",
      conflicts: [{ theirs: "7:00 PM" }],
    });
    row[columnOf(tab, "Start Time")] = { value: "7:00 PM", num: 19 / 24, formula: "=A1" };
    expect(await saveRows(gw, "event", [edit(await event("Dinner"), "start", "18:00")], "T")).toMatchObject({ reason: "blocked" });
  });
  it("refuses bad input, including unsafe links", async () => {
    const m = (await ready()).music[0]!;
    const save = (field: string, to: string) => saveRows(gw, "music", [{ id: m.id, field, from: m.f[field]!.exact, to }], "T");
    expect((await save("link", "javascript:alert(1)")).ok).toBe(false);
    expect((await save("title", " ")).ok).toBe(false);
    expect((await save("link", "https://example.com/song")).ok).toBe(true);
    expect(safeLink("javascript:alert(1)")).toBeNull();
    const e = await event("Dinner");
    for (const [f, v] of [["minutes", "-5"], ["minutes", "1.5"], ["start", "99:00"], ["part", "Lunch"], ["nope", "x"]]) {
      expect((await saveRows(gw, "event", [{ id: e.id, field: f!, from: "", to: v! }], "T")).ok).toBe(false);
    }
  });
  it("adds to the end of a part, and removing keeps the row", async () => {
    expect(await addRow(gw, "event", { title: "Sparklers", part: "Reception", start: "22:00" }, "T")).toEqual({ ok: true });
    const last = (await ready()).events.filter((e) => e.part === "Reception").at(-1)!;
    expect(last).toMatchObject({ title: "Sparklers", start: 1320 });
    const rows = gw.tabs.get(LISTS.event.tab)!.cells.length;
    await saveRows(gw, "event", [edit(last, "status", "Removed")], "T");
    expect(await event("Sparklers")).toBeUndefined();
    expect(gw.tabs.get(LISTS.event.tab)!.cells).toHaveLength(rows);
    expect(gw.tabs.get(SETTINGS_TAB)!.cells.map((r) => r[0]!.value)).toContain("Wedding date");
  });
  it("sends Google real times, even ones that don't divide evenly", async () => {
    const sent: any[] = [];
    const fake = async (_: string, init?: any) => (init && sent.push(...init.data.requests), { sheets: [{ properties: { sheetId: 1, title: "T" } }] });
    await new GoogleSheetGateway(fake as never).apply([{ kind: "set", tab: "T", row: 1, col: 0, value: { num: toFraction(1100), format: "time" } }]);
    const cell = sent.at(-1).updateCells.rows[0].values[0];
    expect(cell.userEnteredFormat.numberFormat.type).toBe("TIME");
    expect(readTime({ value: "", num: Number(cell.userEnteredValue.numberValue.toFixed(10)) })).toBe(1100);
  });
});
