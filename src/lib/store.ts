import "server-only";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BUDGET_TAB } from "./budget/model";
import { rawBudgetTabs } from "./budget/sample";
import { applyBudgetSetup, BUDGET_SETUP_TABS, planBudget } from "./budget/setup";
import { readConfig } from "./config";
import { addRow, setUpDay } from "./day/store";
import { addDays, today } from "./dates";
import { FIELD_COLUMNS, GUEST_TAB } from "./guests/model";
import { rawSampleTabs, SAMPLE_REPLIES } from "./guests/sample";
import { readVenue, saveLayout, setUpVenue } from "./venue/store";
import { assign } from "./venue/model";
import { applySetup, planSetup, SETUP_TABS } from "./guests/setup";
import { GoogleSheetGateway } from "./sheet/google";
import { MemoryGateway } from "./sheet/memory";
import { cellAt, columnOf, type SheetGateway, type Tab } from "./sheet/types";

const holder = globalThis as unknown as { sampleGateway?: Promise<MemoryGateway> };
const FILE = join(process.cwd(), ".sample-data", "sheet.json");

// Kept in a git-ignored file on your computer. Online, the disk is read-only,
// so sample edits live in memory and reset now and then.
const persist = (tabs: Tab[]) => {
  if (process.env.VERCEL) return;
  mkdirSync(join(process.cwd(), ".sample-data"), { recursive: true });
  writeFileSync(FILE, JSON.stringify(tabs));
};

const rawTabs = () => [...rawSampleTabs(), ...rawBudgetTabs(today())];

async function seededSample(): Promise<MemoryGateway> {
  const gateway = new MemoryGateway(rawTabs(), persist);
  const plan = planSetup(await gateway.read(SETUP_TABS));
  await applySetup(
    gateway,
    Object.fromEntries(plan.matches.map((m) => [m.row, m.householdRow])),
    plan.fingerprint,
    "Sample data",
  );
  const budget = planBudget(await gateway.read(BUDGET_SETUP_TABS));
  await applyBudgetSetup(
    gateway,
    {
      paid: Object.fromEntries(budget.newLines.map((l) => [l.row, true])),
      links: Object.fromEntries(budget.links.map((l) => [l.row, l.lineRow])),
    },
    budget.fingerprint,
    "Sample data",
  );
  const guests = (await gateway.read([GUEST_TAB])).get(GUEST_TAB)!;
  const nameCol = columnOf(guests, "Name");
  await gateway.apply(
    guests.cells.flatMap((_, row) => {
      const reply = SAMPLE_REPLIES[cellAt(guests, row, nameCol).value];
      if (!reply) return [];
      const [rsvp, meal = "", dietary = ""] = reply;
      return Object.entries({ rsvp, meal, dietary }).map(([field, value]) => ({
        kind: "set" as const,
        tab: GUEST_TAB,
        row,
        col: columnOf(guests, FIELD_COLUMNS[field as keyof typeof FIELD_COLUMNS]),
        value,
      }));
    }),
  );
  await setUpDay(gateway, { date: addDays(today(), 120), place: "Larkspur Hall, 1 Example Street", ceremony: "16:30" }, "Sample data");
  for (const [title, role, phone, email] of [
    ["Nora Vale", "Bride", "(555) 010-0101", ""],
    ["Theo Marsh", "Groom", "(555) 010-0102", ""],
    ["Ari Bloom", "Photographer", "(555) 010-0103", "ari@example.com"],
    ["Second Verse DJs", "DJ", "(555) 010-0104", "dj@example.com"],
  ]) {
    await addRow(gateway, "contact", { title: title!, role: role!, phone: phone!, email: email! }, "Sample data");
  }
  await setUpVenue(gateway, "Sample data");
  const venue = await readVenue(gateway);
  const reception = venue.status === "ready" && venue.layouts.find((l) => l.name === "Reception");
  if (reception) {
    const table = reception.plan.items.find((i) => i.kind === "table");
    const ids = venue.guests.filter((g) => g.status === "Attending").slice(0, 5).map((g) => g.id);
    if (table) await saveLayout(gateway, reception.id, reception.version, assign(reception.plan, table, ids).plan, "Sample data");
  }
  return gateway;
}

async function openSample(): Promise<MemoryGateway> {
  if (!process.env.VERCEL && existsSync(FILE)) {
    const tabs = JSON.parse(readFileSync(FILE, "utf8")) as Tab[];
    // Sample files saved before Budget existed are replaced.
    if (tabs.some((t) => t.title === BUDGET_TAB)) return new MemoryGateway(tabs, persist);
  }
  return seededSample();
}

export const isSample = () => readConfig(process.env).source === "sample";

export async function getGateway(): Promise<SheetGateway> {
  const config = readConfig(process.env);
  if (config.errors.length) throw new Error("The site's settings are incomplete.");
  if (config.source === "sheet") return GoogleSheetGateway.fromEnv();
  return (holder.sampleGateway ??= openSample());
}

export async function resetSample(kind: "ready" | "raw"): Promise<void> {
  if (!isSample()) throw new Error("Only sample data can be reset.");
  if (kind === "ready") {
    holder.sampleGateway = seededSample();
  } else {
    const gateway = new MemoryGateway(rawTabs(), persist);
    persist([...gateway.tabs.values()]);
    holder.sampleGateway = Promise.resolve(gateway);
  }
  await holder.sampleGateway;
}
