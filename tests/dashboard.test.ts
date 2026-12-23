import { beforeEach, describe, expect, it, vi } from "vitest";
import { rawBudgetTabs } from "@/lib/budget/sample";
import { applyBudgetSetup, BUDGET_SETUP_TABS, planBudget } from "@/lib/budget/setup";
import { readDashboard } from "@/lib/dashboard/read";
import { findTasks } from "@/lib/dashboard/tasks";
import { saveRows, setUpDay } from "@/lib/day/store";
import { GUEST_TAB } from "@/lib/guests/model";
import { rawSampleTabs } from "@/lib/guests/sample";
import { applySetup, planSetup, SETUP_TABS } from "@/lib/guests/setup";
import { MemoryGateway } from "@/lib/sheet/memory";
import { LOG_TAB } from "@/lib/sheet/safe-save";
import { columnOf } from "@/lib/sheet/types";
import { assign } from "@/lib/venue/model";
import { saveLayout, setUpVenue } from "@/lib/venue/store";

const NOW = "2027-03-10";
let gw: MemoryGateway;
const read = () => readDashboard(gw, NOW);
const tasks = async () => findTasks(await read()).map((t) => `${t.level}: ${t.text}`);
const guestSetup = async () => {
  const p = planSetup(await gw.read(SETUP_TABS));
  await applySetup(gw, Object.fromEntries(p.matches.map((m) => [m.row, m.householdRow])), p.fingerprint, "T");
};

beforeEach(() => {
  gw = new MemoryGateway([...rawSampleTabs(), ...rawBudgetTabs(NOW)]);
});

describe("dashboard", () => {
  it("copes with nothing, or only some parts, set up", async () => {
    expect(await read()).toEqual({ guests: null, budget: null, venue: null, day: null });
    expect(await tasks()).toEqual([]);
    await guestSetup();
    expect(await read()).toMatchObject({ guests: { guests: expect.any(Array) }, budget: null, venue: null, day: null });
  });

  describe("with everything set up", () => {
    beforeEach(async () => {
      await guestSetup();
      const b = planBudget(await gw.read(BUDGET_SETUP_TABS));
      await applyBudgetSetup(
        gw,
        { paid: Object.fromEntries(b.newLines.map((l) => [l.row, true])), links: Object.fromEntries(b.links.map((l) => [l.row, l.lineRow])) },
        b.fingerprint,
        "T",
      );
      await setUpVenue(gw, "T");
      await setUpDay(gw, { date: "2027-06-01", place: "", ceremony: "16:30" }, "T");
    });

    it("lists what's late first, then what's coming, then open questions", async () => {
      const list = await tasks();
      expect(list[0]).toBe("now: Overdue: Finch Paper Co., $380.00");
      expect(list[1]).toBe("soon: Pay: Second Verse DJs, $1,100.00");
      expect(list).toContain("decide: Get quotes for 2 categories");
      expect(list).toContain("decide: Get real room measurements");
      expect(list).toContain("decide: Set times for 27 events");
      expect(list).toContain("decide: Pick songs for 13 moments");
      expect(list.map((t) => t.split(":")[0])).toEqual([...list.map((t) => t.split(":")[0]!)].sort((a, b) => ["now", "soon", "decide"].indexOf(a) - ["now", "soon", "decide"].indexOf(b)));
    });

    it("notices declined guests in seats, missing meals and time clashes", async () => {
      const d = await read();
      const reception = d.venue!.layouts.find((l) => l.name === "Reception")!;
      const [a, b] = d.guests!.guests;
      const table = reception.plan.items.find((i) => i.kind === "table")!;
      await saveLayout(gw, reception.id, reception.version, assign(reception.plan, table, [a!.id]).plan, "T");
      const tab = gw.tabs.get(GUEST_TAB)!;
      const set = (id: string, v: string) => (tab.cells.find((r) => r[5]!.value === id)![columnOf(tab, "RSVP")] = { value: v });
      set(a!.id, "Declined");
      set(b!.id, "Attending");
      const [x, y] = d.day!.events;
      for (const e of [x!, y!]) {
        await saveRows(
          gw,
          "event",
          [
            { id: e.id, field: "start", from: "", to: "10:00" },
            { id: e.id, field: "minutes", from: "", to: "30" },
            { id: e.id, field: "person", from: "", to: "Kim" },
          ],
          "T",
        );
      }
      const list = await tasks();
      expect(list).toContain("now: Free 1 seat in Reception");
      expect(list).toContain("now: Fix 1 time clash");
      expect(list).toContain("soon: Choose meals for 1 attending guest");
      expect(list).toContain("soon: Seat 1 attending guest in Reception");
    });

    it("reads the sheet once, skips the change log and never writes", async () => {
      const reads = vi.spyOn(gw, "read");
      const writes = vi.spyOn(gw, "apply");
      await read();
      expect(reads).toHaveBeenCalledTimes(1);
      expect(reads.mock.calls[0]![0]).not.toContain(LOG_TAB);
      expect(writes).not.toHaveBeenCalled();
    });

    it("still finds a layout whose tab was renamed in the sheet", async () => {
      await gw.apply([{ kind: "renameTab", tab: "Layout - Reception", to: "Dinner plan" }]);
      expect((await read()).venue!.layouts).toHaveLength(3);
    });
  });
});
