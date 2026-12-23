import { beforeEach, describe, expect, it } from "vitest";
import { addGuest } from "@/lib/guests/add";
import { GUEST_TAB, HOUSEHOLD_TAB, readGuestData, SETTINGS_TAB, totals } from "@/lib/guests/model";
import { rawSampleTabs } from "@/lib/guests/sample";
import { applySetup, planSetup, SETUP_TABS, similarity, splitHousehold } from "@/lib/guests/setup";
import { MemoryGateway } from "@/lib/sheet/memory";
import { LOG_TAB, saveEdits } from "@/lib/sheet/safe-save";
import { columnOf, type Op } from "@/lib/sheet/types";

let gw: MemoryGateway;
const tab = (title: string) => gw.tabs.get(title)!;
const data = () => readGuestData(gw.tabs);
const guest = (name: string) => data().guests.find((g) => g.name === name)!;
const rowOf = (name: string) => tab(GUEST_TAB).cells.findIndex((r) => r[0]?.value === name);
const edit = (id: string, from: string, to: string, column = "RSVP") => ({
  tab: GUEST_TAB,
  idColumn: "Guest ID",
  id,
  column,
  from,
  to,
});
const plan = async () => planSetup(await gw.read(SETUP_TABS));
async function setup() {
  const p = await plan();
  return applySetup(gw, Object.fromEntries(p.matches.map((m) => [m.row, m.householdRow])), p.fingerprint, "T");
}

beforeEach(async () => {
  gw = new MemoryGateway(rawSampleTabs());
  expect(await setup()).toEqual({ ok: true });
});

describe("setup", () => {
  it("leaves every existing cell alone and only adds to the right", () => {
    const raw = rawSampleTabs();
    for (const original of raw) {
      original.cells.forEach((row, r) =>
        row.forEach((cell, c) => expect(tab(original.title).cells[r]![c]).toEqual(cell)),
      );
    }
  });
  it("extends the filter so sorting carries the new columns", () => {
    expect(tab(GUEST_TAB).filter!.range.endColumnIndex).toBe(10);
  });
  it("gives everyone a unique ID and a household", () => {
    const { guests, issues } = data();
    expect(new Set(guests.map((g) => g.id)).size).toBe(24);
    expect(guests.every((g) => g.householdId)).toBe(true);
    expect(issues).toEqual([]);
  });
  it("is safe to run twice, and fills in only rows added later", async () => {
    const id = guest("Nora Vale").id;
    tab(GUEST_TAB).cells.push([{ value: "Typed By Hand" }]);
    expect((await plan()).guestsNeedingIds).toBe(1);
    expect((await setup()).ok).toBe(true);
    expect(guest("Nora Vale").id).toBe(id);
    expect(guest("Typed By Hand").id).toMatch(/^G-/);
  });
  it("stops if the sheet changed during review", async () => {
    gw = new MemoryGateway(rawSampleTabs());
    const p = await plan();
    tab(GUEST_TAB).cells[1]![1] = { value: "Edited" };
    expect(await applySetup(gw, {}, p.fingerprint, "T")).toMatchObject({ ok: false, reason: "blocked" });
    expect(gw.tabs.has(LOG_TAB)).toBe(false);
  });
  it("suggests near matches but needs a decision, and reports unlisted people", async () => {
    gw = new MemoryGateway(rawSampleTabs());
    const p = await plan();
    expect(p.matches.filter((m) => m.kind === "likely").map((m) => [m.guest, m.matchedName])).toEqual([
      ["Petra Lindqvist (Vale)", "Petra Lindqvist"],
      ["Mattie Osei", "Matthew Osei"],
      ["Tommy Ashby", "Thomas Ashby"],
      ["Emeka Holt (Sunniva's SO)", "Emeka Holt"],
    ]);
    expect(p.unlisted.map((u) => u.name)).toEqual(["Rowan Dune"]);
    expect(await applySetup(gw, {}, p.fingerprint, "T")).toMatchObject({ ok: false });
  });
  it("splits household names without breaking names that contain 'and'", () => {
    expect(splitHousehold("Sandy Anders, Bo Rand, and Al Land & Cy Wu, ")).toEqual([
      "Sandy Anders",
      "Bo Rand",
      "Al Land",
      "Cy Wu",
    ]);
    expect(similarity("Nora Vale", "Theo Marsh")).toBe(0);
    expect(similarity("Harold Quill", "Winifred Quill")).toBe(0);
  });
});

describe("saving", () => {
  it("still hits the right guest after the sheet is sorted", async () => {
    const before = guest("Yusuf Kaplan");
    const cells = tab(GUEST_TAB).cells;
    tab(GUEST_TAB).cells = [cells[0]!, ...cells.slice(1).reverse()];
    expect(await saveEdits(gw, [edit(before.id, "Pending", "Attending")], "T")).toEqual({ ok: true });
    expect(guest("Yusuf Kaplan").rsvp).toBe("Attending");
    expect(data().guests.filter((g) => g.rsvp === "Attending")).toHaveLength(1);
  });
  it("still works after columns are moved", async () => {
    for (const row of tab(GUEST_TAB).cells) {
      while (row.length < 10) row.push({ value: "" });
      row.reverse();
    }
    const g = guest("Nora Vale");
    expect((await saveEdits(gw, [edit(g.id, "Pending", "Declined")], "T")).ok).toBe(true);
    expect(guest("Nora Vale").rsvp).toBe("Declined");
  });
  it("saves nothing when any cell has a newer change", async () => {
    const [a, b] = [guest("Nora Vale"), guest("Theo Marsh")];
    const col = columnOf(tab(GUEST_TAB), "RSVP");
    tab(GUEST_TAB).cells[rowOf("Theo Marsh")]![col] = { value: "Declined" };
    const result = await saveEdits(
      gw,
      [edit(a.id, "Pending", "Attending"), edit(b.id, "Pending", "Attending")],
      "T",
    );
    expect(result).toMatchObject({
      reason: "conflict",
      conflicts: [{ id: b.id, theirs: "Declined", yours: "Attending" }],
    });
    expect(guest("Nora Vale").rsvp).toBe("Pending");
    expect(guest("Theo Marsh").rsvp).toBe("Declined");
  });
  it("never overwrites a formula", async () => {
    const g = guest("Nora Vale");
    const col = columnOf(tab(GUEST_TAB), "Meal");
    tab(GUEST_TAB).cells[rowOf("Nora Vale")]![col] = { value: "", formula: "=B2" };
    expect(await saveEdits(gw, [edit(g.id, "", "Fish", "Meal")], "T")).toMatchObject({ reason: "blocked" });
    expect(tab(GUEST_TAB).cells[rowOf("Nora Vale")]![col]!.formula).toBe("=B2");
  });
  it("refuses missing and duplicated IDs", async () => {
    const g = guest("Nora Vale");
    expect(await saveEdits(gw, [edit("G-GONE", "Pending", "Attending")], "T")).toMatchObject({ reason: "blocked" });
    tab(GUEST_TAB).cells.push(structuredClone(tab(GUEST_TAB).cells[rowOf("Nora Vale")]!));
    expect(await saveEdits(gw, [edit(g.id, "Pending", "Attending")], "T")).toMatchObject({ reason: "blocked" });
    expect(data().issues).toHaveLength(1);
  });
  it("lets only one of two simultaneous saves win", async () => {
    const g = guest("Nora Vale");
    const results = await Promise.all([
      saveEdits(gw, [edit(g.id, "Pending", "Attending")], "A"),
      saveEdits(gw, [edit(g.id, "Pending", "Declined")], "B"),
    ]);
    expect(results.map((r) => r.ok)).toEqual([true, false]);
  });
  it("warns if the sheet is sorted between the check and the write", async () => {
    const g = guest("Nora Vale");
    const apply = gw.apply.bind(gw);
    gw.apply = async (ops: Op[]) => {
      const cells = tab(GUEST_TAB).cells;
      tab(GUEST_TAB).cells = [cells[0]!, ...cells.slice(1).reverse()];
      await apply(ops);
    };
    expect(await saveEdits(gw, [edit(g.id, "Pending", "Attending")], "T")).toMatchObject({
      ok: true,
      warning: expect.stringContaining(g.id),
    });
  });
  it("logs who changed what", async () => {
    const g = guest("Nora Vale");
    await saveEdits(gw, [edit(g.id, "Pending", "Attending")], "Nora");
    expect(tab(LOG_TAB).cells.at(-1)!.map((c) => c.value).slice(1)).toEqual([
      "Nora",
      GUEST_TAB,
      g.id,
      "RSVP",
      "Pending",
      "Attending",
    ]);
  });
});

describe("adding guests and totals", () => {
  const person = { name: "Ada New", category: "Friend", side: "Bride", under21: false, household: "new" };
  it("adds a guest with their own household, and refuses duplicates", async () => {
    expect(await addGuest(gw, person, "T")).toEqual({ ok: true });
    const added = guest("Ada New");
    expect(data().households.find((h) => h.id === added.householdId)?.name).toBe("Ada New");
    expect(tab(HOUSEHOLD_TAB).cells.at(-1)![0]!.value).toBe("Ada New");
    expect((await addGuest(gw, { ...person, name: "ada new" }, "T")).ok).toBe(false);
  });
  it("counts meals only for people attending", () => {
    const g = (rsvp: string, meal: string, dietary = "") => ({ rsvp, meal, dietary });
    expect(
      totals([g("Attending", "Fish"), g("yes", ""), g("Declined", "Fish"), g("", ""), g("maybe", "")], ["Fish", "Beef"]),
    ).toEqual({
      invited: 5,
      attending: 2,
      declined: 1,
      pending: 2,
      meals: [
        { name: "Fish", count: 1 },
        { name: "Beef", count: 0 },
      ],
      mealMissing: 1,
      dietary: 0,
    });
    expect(data().meals).toContain("Kids");
    expect(gw.tabs.has(SETTINGS_TAB)).toBe(true);
  });
});
