"use server";

import { revalidatePath } from "next/cache";
import { signOut } from "@/auth";
import { requireViewer } from "@/lib/access";
import { isIsoDay } from "@/lib/dates";
import { LISTS, type ListName } from "@/lib/day/model";
import { addRow, DATE_KEY, PLACE_KEY, saveRows, setUpDay, type RowEdit } from "@/lib/day/store";
import { SETTINGS_TAB } from "@/lib/guests/model";
import { saveEdits, type SaveResult } from "@/lib/sheet/safe-save";
import type { SheetGateway } from "@/lib/sheet/types";
import { getGateway } from "@/lib/store";

const invalid = (message: string): SaveResult => ({ ok: false, reason: "blocked", message });
const isText = (v: unknown, max = 1000): v is string => typeof v === "string" && v.length <= max;
const isList = (v: unknown): v is ListName => typeof v === "string" && Object.hasOwn(LISTS, v);

async function attempt(work: (g: SheetGateway, who: string) => Promise<SaveResult>): Promise<SaveResult> {
  const viewer = await requireViewer();
  try {
    const result = await work(await getGateway(), viewer.name);
    revalidatePath("/wedding-day");
    revalidatePath("/day");
    return result;
  } catch (error) {
    console.error("Wedding day save failed", error instanceof Error ? error.message : "");
    return invalid("The save didn't finish, and it may or may not have reached the sheet. Reload to check.");
  }
}

export async function startDay(date: string, ceremony: string, place: string): Promise<SaveResult> {
  if (!isText(date, 10) || !isText(ceremony, 5) || !isText(place, 200)) return invalid("Check the details.");
  return attempt((g, who) => setUpDay(g, { date, ceremony, place }, who));
}

export async function editRows(list: ListName, edits: RowEdit[]): Promise<SaveResult> {
  if (!isList(list) || !Array.isArray(edits) || !edits.length || edits.length > 200) return invalid("Nothing to save.");
  if (!edits.every((e) => isText(e?.id, 40) && isText(e.field, 20) && isText(e.from, 5000) && isText(e.to))) {
    return invalid("That change isn't valid.");
  }
  return attempt((g, who) => saveRows(g, list, edits, who));
}

export async function createRow(list: ListName, values: Record<string, string>): Promise<SaveResult> {
  if (!isList(list) || typeof values !== "object" || values === null || !Object.values(values).every((v) => isText(v))) {
    return invalid("Check the details.");
  }
  return attempt((g, who) => addRow(g, list, values, who));
}

export async function saveInfo(from: { date: string; place: string }, to: { date: string; place: string }): Promise<SaveResult> {
  if (!isText(from?.date) || !isText(from.place) || !isIsoDay(to?.date) || !isText(to.place, 200)) {
    return invalid("Enter the wedding date.");
  }
  return attempt((g, who) =>
    saveEdits(
      g,
      [
        { id: DATE_KEY, from: from.date, to: to.date },
        { id: PLACE_KEY, from: from.place, to: to.place.trim() },
      ].map((e) => ({ tab: SETTINGS_TAB, idColumn: "Setting", column: "Value", ...e })),
      who,
    ),
  );
}

export async function leave() {
  await signOut({ redirectTo: "/login" });
}
