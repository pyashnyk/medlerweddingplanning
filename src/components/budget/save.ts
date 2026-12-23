import type { SaveResult } from "@/lib/sheet/safe-save";

export type Notify = (n: { tone: "ok" | "bad"; text: string } | null) => void;

/** Turns a lost connection into a normal failed save. */
export const settle = (p: Promise<SaveResult>): Promise<SaveResult> =>
  p.catch(() => ({
    ok: false,
    reason: "blocked",
    message: "You seem to be offline. Reload to check whether that was saved.",
  }));

export const conflictText = (r: SaveResult) =>
  !r.ok && r.reason === "conflict"
    ? `Not saved, because the sheet changed: ${r.conflicts
        .map((c) => `${c.column} is now ${c.theirs || "blank"}`)
        .join("; ")}.`
    : "";
