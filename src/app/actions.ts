"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/access";
import { addGuest, type NewGuest } from "@/lib/guests/add";
import {
  FIELD_COLUMNS,
  GUEST_TAB,
  HOUSEHOLD_ID,
  HOUSEHOLD_TAB,
  MEALS_KEY,
  parseMeals,
  RSVPS,
  SETTINGS_TAB,
  type Field,
} from "@/lib/guests/model";
import { applySetup } from "@/lib/guests/setup";
import { saveEdits, rowsWithId, type SaveResult } from "@/lib/sheet/safe-save";
import { getGateway, resetSample } from "@/lib/store";

export type GuestEdit = { id: string; field: Field; from: string; to: string };

const invalid = (message: string): SaveResult => ({ ok: false, reason: "blocked", message });
const isText = (v: unknown, max = 500): v is string => typeof v === "string" && v.length <= max;

async function attempt(work: () => Promise<SaveResult>): Promise<SaveResult> {
  try {
    const result = await work();
    revalidatePath("/", "layout");
    return result;
  } catch (error) {
    console.error("Save failed", error instanceof Error ? error.message : "");
    return invalid("The save didn't finish, and it may or may not have reached the sheet. Reload to check.");
  }
}

export async function saveGuests(edits: GuestEdit[]): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (!Array.isArray(edits) || edits.length === 0 || edits.length > 50) return invalid("Nothing to save.");
  for (const e of edits) {
    if (!isText(e?.id, 40) || !isText(e.from, 5000) || !isText(e.to) || !Object.hasOwn(FIELD_COLUMNS, e.field)) {
      return invalid("That change isn't valid.");
    }
    if (e.field === "rsvp" && !(RSVPS as readonly string[]).includes(e.to)) return invalid("Unknown RSVP.");
  }
  return attempt(async () => {
    const gateway = await getGateway();
    const targets = [...new Set(edits.filter((e) => e.field === "householdId" && e.to).map((e) => e.to))];
    if (targets.length) {
      const tab = (await gateway.read([HOUSEHOLD_TAB])).get(HOUSEHOLD_TAB);
      if (!tab || targets.some((id) => rowsWithId(tab, HOUSEHOLD_ID, id).length !== 1)) {
        return invalid("That household is no longer in the sheet. Reload and try again.");
      }
    }
    return saveEdits(
      gateway,
      edits.map((e) => ({
        tab: GUEST_TAB,
        idColumn: "Guest ID",
        id: e.id,
        column: FIELD_COLUMNS[e.field],
        from: e.from,
        to: e.to,
      })),
      viewer.name,
    );
  });
}

export async function saveMeals(from: string, meals: string[]): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (!isText(from, 5000) || !Array.isArray(meals) || meals.length > 20 || !meals.every((m) => isText(m, 60))) {
    return invalid("That list isn't valid.");
  }
  const list = parseMeals(meals.map((m) => m.replaceAll("|", "/")).join("|"));
  if (!list.length) return invalid("Keep at least one meal choice.");
  return attempt(async () =>
    saveEdits(
      await getGateway(),
      [{ tab: SETTINGS_TAB, idColumn: "Setting", id: MEALS_KEY, column: "Value", from, to: list.join(" | ") }],
      viewer.name,
    ),
  );
}

export async function createGuest(guest: NewGuest): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (
    !isText(guest?.name, 120) ||
    !isText(guest.category, 80) ||
    !["Bride", "Groom"].includes(guest.side) ||
    typeof guest.under21 !== "boolean" ||
    !isText(guest.household, 40)
  ) {
    return invalid("Check the new guest's details.");
  }
  return attempt(async () => addGuest(await getGateway(), guest, viewer.name));
}

export async function runSetup(
  choices: Record<number, number | null>,
  fingerprint: string,
): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (typeof choices !== "object" || choices === null || !isText(fingerprint, 64)) return invalid("Reload and try again.");
  return attempt(async () => applySetup(await getGateway(), choices, fingerprint, viewer.name));
}

export async function resetSampleData(kind: "ready" | "raw"): Promise<void> {
  await requireViewer();
  await resetSample(kind === "raw" ? "raw" : "ready");
  revalidatePath("/", "layout");
}
