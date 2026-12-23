import { SETTINGS_HEADERS, SETTINGS_TAB, text } from "../guests/model";
import { LOG_TAB, logOp, oneAtATime, rowsWithId, saveEdits, type SaveResult } from "../sheet/safe-save";
import type { SheetGateway, Tab } from "../sheet/types";

export const PRIORITIES = ["High", "Medium", "Low"] as const;
export type Priority = (typeof PRIORITIES)[number];

/** How many months before the wedding each category is usually settled. First match wins. */
const LEADS: [RegExp, number][] = [
  [/alteration/i, 3],
  [/cater|bever|bar\b|drink|venue|photo|video|dj|band|music|entertain/i, 10],
  [/rehearsal|flor|flower|groom|suit|attire|dress/i, 8],
  [/hair|makeup|station|invit/i, 7],
  [/transport|shuttle|cake|dessert|rental/i, 6],
];
export const quoteLead = (category: string) => LEADS.find(([re]) => re.test(category))?.[1] ?? 8;

/** Rises on its own as the wedding gets closer to the time something is usually settled. */
export function suggest(lead: number, daysLeft: number | null): Priority {
  const spare = (daysLeft ?? 270) / 30.4 - lead;
  return spare <= 1.5 ? "High" : spare <= 5 ? "Medium" : "Low";
}

const PREFIX = "Priority: ";
export const isTaskKey = (key: unknown): key is string =>
  typeof key === "string" && /^(due dates|room sizes|dance floor|event times|songs|contacts|quote B-[A-Z0-9]{8})$/.test(key);

/** Your own choices, by task. Anything else in the cell is ignored. */
export function readPriorities(settings: Tab | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (let r = 1; settings && r < settings.cells.length; r++) {
    const name = text(settings, r, "Setting").trim();
    if (name.startsWith(PREFIX)) out[name.slice(PREFIX.length)] = text(settings, r, "Value");
  }
  return out;
}

export async function savePriority(gateway: SheetGateway, key: string, from: string, to: Priority, who: string): Promise<SaveResult> {
  const id = PREFIX + key;
  const added = await oneAtATime(async (): Promise<SaveResult | null> => {
    const tabs = await gateway.read([SETTINGS_TAB, LOG_TAB]);
    const settings = tabs.get(SETTINGS_TAB);
    if (!settings || !tabs.has(LOG_TAB)) return { ok: false, reason: "blocked", message: "Set up your guests first." };
    if (rowsWithId(settings, SETTINGS_HEADERS[0]!, id).length) return null;
    await gateway.apply([
      { kind: "append", tab: SETTINGS_TAB, values: [id, to] },
      logOp(who, SETTINGS_TAB, id, "Value", "", to),
    ]);
    return { ok: true };
  });
  return added ?? saveEdits(gateway, [{ tab: SETTINGS_TAB, idColumn: "Setting", id, column: "Value", from, to }], who);
}
