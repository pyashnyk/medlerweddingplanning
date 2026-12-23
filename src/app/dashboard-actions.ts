"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/access";
import { isTaskKey, PRIORITIES, savePriority, type Priority } from "@/lib/dashboard/priority";
import type { SaveResult } from "@/lib/sheet/safe-save";
import { getGateway } from "@/lib/store";

export async function setPriority(key: string, from: string, to: Priority): Promise<SaveResult> {
  const viewer = await requireViewer();
  if (!isTaskKey(key) || typeof from !== "string" || from.length > 5000 || !PRIORITIES.includes(to)) {
    return { ok: false, reason: "blocked", message: "That priority isn't valid." };
  }
  try {
    const result = await savePriority(await getGateway(), key, from, to, viewer.name);
    revalidatePath("/");
    return result;
  } catch (error) {
    console.error("Priority save failed", error instanceof Error ? error.message : "");
    return { ok: false, reason: "blocked", message: "That may not have saved. Reload to check." };
  }
}
