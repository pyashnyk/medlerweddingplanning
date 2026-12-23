"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/access";
import { SETTINGS_TAB } from "@/lib/guests/model";
import { saveEdits, type SaveResult } from "@/lib/sheet/safe-save";
import type { SheetGateway } from "@/lib/sheet/types";
import { getGateway } from "@/lib/store";
import { sizeText } from "@/lib/venue/geometry";
import { ROOMS, type Plan, type RoomName } from "@/lib/venue/model";
import {
  archiveLayout,
  createLayout,
  createStarter,
  renameLayout,
  roomKey,
  saveLayout,
  setUpVenue,
  type LayoutResult,
} from "@/lib/venue/store";

type Blocked = { ok: false; reason: "blocked"; message: string };
const invalid = (message: string): Blocked => ({ ok: false, reason: "blocked", message });
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const isRoom = (v: unknown): v is RoomName => (ROOMS as readonly unknown[]).includes(v);

async function attempt<T>(work: (g: SheetGateway, who: string) => Promise<T>, refresh = true): Promise<T | Blocked> {
  const viewer = await requireViewer();
  try {
    const result = await work(await getGateway(), viewer.name);
    if (refresh) revalidatePath("/venue", "layout");
    return result;
  } catch (error) {
    console.error("Venue save failed", error instanceof Error ? error.message : "");
    return invalid("The save didn't finish, and it may or may not have reached the sheet. Reload to check.");
  }
}

export async function startVenue() {
  return attempt((g, who) => setUpVenue(g, who));
}

export async function newLayout(
  name: string,
  room: RoomName,
  type: "Ceremony" | "Cocktail hour" | "Reception" | "Empty",
): Promise<LayoutResult> {
  if (!isText(name, 80) || !isRoom(room) || !["Ceremony", "Cocktail hour", "Reception", "Empty"].includes(type)) {
    return invalid("Check the new layout's details.");
  }
  return attempt((g, who) => createStarter(g, name, room, type, who));
}

export async function saveAsNew(name: string, room: RoomName, plan: Plan): Promise<LayoutResult> {
  if (!isText(name, 80) || !isRoom(room)) return invalid("Check the new layout's details.");
  return attempt((g, who) => createLayout(g, name, room, plan, who));
}

// The editor keeps its own copy, so the page underneath isn't refreshed mid-edit.
export async function savePlan(id: string, version: string, plan: Plan): Promise<LayoutResult> {
  if (!isText(id, 40) || !isText(version, 64)) return invalid("Reload and try again.");
  return attempt((g, who) => saveLayout(g, id, version, plan, who), false);
}

export async function rename(id: string, from: string, name: string) {
  if (!isText(id, 40) || !isText(from, 80) || !isText(name, 80)) return invalid("Check the name.");
  return attempt((g, who) => renameLayout(g, id, from, name, who));
}

export async function archive(id: string) {
  if (!isText(id, 40)) return invalid("Reload and try again.");
  return attempt((g, who) => archiveLayout(g, id, who));
}

export async function saveRoom(room: RoomName, from: string, w: number, d: number, measured: boolean): Promise<SaveResult> {
  const ok = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 10 && n <= 300;
  if (!isRoom(room) || !isText(from, 200) || !ok(w) || !ok(d) || typeof measured !== "boolean") {
    return invalid("Enter sizes between 10 and 300 feet.");
  }
  const size = { w: Math.round(w * 100) / 100, d: Math.round(d * 100) / 100, measured };
  return attempt((g, who) =>
    saveEdits(
      g,
      [{ tab: SETTINGS_TAB, idColumn: "Setting", id: roomKey(room), column: "Value", from, to: sizeText(size) }],
      who,
    ),
  );
}
