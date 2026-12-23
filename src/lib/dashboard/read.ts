import { BUDGET_TAB, isBudgetSetUp, PAYMENT_TAB, readBudget, VENDOR_TAB, type BudgetData } from "../budget/model";
import { DAY_TABS } from "../day/model";
import { readWeddingDay, type DayState } from "../day/store";
import { GUEST_TAB, HOUSEHOLD_TAB, isSetUp, readGuestData, SETTINGS_TAB, type GuestData } from "../guests/model";
import { LOG_TAB } from "../sheet/safe-save";
import type { Op, SheetGateway, Tab } from "../sheet/types";
import { readPriorities } from "./priority";
import { INDEX_TAB, readVenue, type VenueState } from "../venue/store";

/** Reads every tab the dashboard needs in one go, then answers from that copy. */
class Snapshot implements SheetGateway {
  private constructor(
    private live: SheetGateway,
    private titles: { title: string; sheetId: number }[],
    private tabs: Map<string, Tab>,
  ) {}

  static async take(live: SheetGateway): Promise<Snapshot> {
    const titles = await live.list();
    const known = [GUEST_TAB, HOUSEHOLD_TAB, SETTINGS_TAB, BUDGET_TAB, VENDOR_TAB, PAYMENT_TAB, INDEX_TAB, ...DAY_TABS];
    const wanted = titles.map((t) => t.title).filter((t) => known.includes(t) || t.startsWith("Layout - "));
    const tabs = await live.read(wanted);
    // The change log only needs to exist here. It grows long, so it isn't loaded.
    const log = titles.find((t) => t.title === LOG_TAB);
    if (log) tabs.set(LOG_TAB, { ...log, rowCount: 0, columnCount: 0, cells: [] });
    return new Snapshot(live, titles, tabs);
  }
  async list() {
    return this.titles;
  }
  async read(titles: string[]) {
    const out = new Map(titles.flatMap((t) => (this.tabs.has(t) ? [[t, this.tabs.get(t)!] as const] : [])));
    // A layout tab renamed in the sheet isn't in the copy yet.
    const missing = titles.filter((t) => !out.has(t) && this.titles.some((x) => x.title === t));
    if (missing.length) for (const [t, tab] of await this.live.read(missing)) out.set(t, tab);
    return out;
  }
  async apply(_: Op[]): Promise<void> {
    throw new Error("The dashboard never writes to the sheet.");
  }
}

export type Dashboard = {
  /** Null means that part hasn't been set up. */
  guests: GuestData | null;
  budget: BudgetData | null;
  venue: Extract<VenueState, { status: "ready" }> | null;
  day: Extract<DayState, { status: "ready" }> | null;
  /** Priorities you've chosen yourselves, by task. */
  priorities: Record<string, string>;
};

export async function readDashboard(gateway: SheetGateway, today: string): Promise<Dashboard> {
  const sheet = await Snapshot.take(gateway);
  const tabs = await sheet.read([GUEST_TAB, HOUSEHOLD_TAB, SETTINGS_TAB, BUDGET_TAB, VENDOR_TAB, PAYMENT_TAB]);
  const venue = await readVenue(sheet);
  // Damaged wedding day tabs shouldn't take the rest of the page down with them.
  const day = await readWeddingDay(sheet).catch(() => null);
  return {
    guests: isSetUp(tabs) ? readGuestData(tabs) : null,
    budget: isBudgetSetUp(tabs) ? readBudget(tabs, today) : null,
    venue: venue.status === "ready" ? venue : null,
    day: day?.status === "ready" ? day : null,
    priorities: readPriorities(tabs.get(SETTINGS_TAB)),
  };
}
