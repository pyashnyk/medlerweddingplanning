import { LOG_TAB, logOp, oneAtATime, type SaveResult } from "../sheet/safe-save";
import { rowValues, type Op, type SheetGateway } from "../sheet/types";
import { GUEST_TAB, HOUSEHOLD_ID, HOUSEHOLD_NAME, HOUSEHOLD_TAB, isSetUp, readGuestData, SETTINGS_TAB } from "./model";
import { newId } from "./setup";

export type NewGuest = {
  name: string;
  category: string;
  side: string;
  under21: boolean;
  /** An existing household ID, "new" for their own household, or "" for none. */
  household: string;
};

export function addGuest(gateway: SheetGateway, guest: NewGuest, who: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    const block = (message: string): SaveResult => ({ ok: false, reason: "blocked", message });
    const name = guest.name.trim();
    if (!name) return block("Enter a name.");
    const tabs = await gateway.read([GUEST_TAB, HOUSEHOLD_TAB, SETTINGS_TAB, LOG_TAB]);
    if (!isSetUp(tabs) || !tabs.has(LOG_TAB)) return block("The sheet needs setup first.");
    const data = readGuestData(tabs);
    if (data.guests.some((g) => g.name.toLowerCase() === name.toLowerCase())) {
      return block(`${name} is already on the guest list.`);
    }
    const ops: Op[] = [];
    let householdId = guest.household;
    if (householdId === "new") {
      householdId = newId("H");
      ops.push({
        kind: "append",
        tab: HOUSEHOLD_TAB,
        values: rowValues(tabs.get(HOUSEHOLD_TAB)!, { [HOUSEHOLD_NAME]: name, [HOUSEHOLD_ID]: householdId }),
      });
      ops.push(logOp(who, HOUSEHOLD_TAB, householdId, "New household", "", name));
    } else if (householdId && !data.households.some((h) => h.id === householdId)) {
      return block("That household is no longer in the sheet. Reload and try again.");
    }
    const id = newId("G");
    ops.push({
      kind: "append",
      tab: GUEST_TAB,
      values: rowValues(tabs.get(GUEST_TAB)!, {
        Name: name,
        Category: guest.category.trim(),
        "Bride or Groom?": guest.side,
        "Under 21?": guest.under21 ? "Yes" : "No",
        "Guest ID": id,
        "Household ID": householdId,
        RSVP: "Pending",
      }),
    });
    ops.push(logOp(who, GUEST_TAB, id, "New guest", "", name));
    await gateway.apply(ops);
    return { ok: true };
  });
}
