"use client";

import { useState, useTransition } from "react";
import { createRow, editRows } from "@/app/day-actions";
import { LISTS, type ListName, type Row } from "@/lib/day/model";
import type { RowEdit } from "@/lib/day/store";
import type { SaveResult } from "@/lib/sheet/safe-save";

export type Notify = (n: { tone: "ok" | "bad"; text: string } | null) => void;

const settle = (p: Promise<SaveResult>): Promise<SaveResult> =>
  p.catch(() => ({ ok: false, reason: "blocked", message: "You seem to be offline. Reload to check whether that was saved." }));
const conflictText = (r: SaveResult) =>
  !r.ok && r.reason === "conflict"
    ? `Not saved, because the sheet changed: ${[...new Set(r.conflicts.map((c) => `${c.column} is now ${c.theirs || "blank"}`))].join("; ")}.`
    : "";

/** One-tap changes, such as moving a row. */
export function useQuickSave(list: ListName, notify: Notify) {
  const [busy, start] = useTransition();
  const save = (edits: RowEdit[], text: string) =>
    start(async () => {
      const r = await settle(editRows(list, edits));
      notify(
        r.ok ? { tone: r.warning ? "bad" : "ok", text: r.warning ?? text } : { tone: "bad", text: conflictText(r) || r.message },
      );
    });
  return { busy, save };
}

/** A form for one row. Remembers what each cell held when it opened. */
export function useRowForm(list: ListName, row: Row | null, defaults: Record<string, string>, onDone: (text: string) => void) {
  const fields = Object.keys(defaults);
  const [original] = useState(() => Object.fromEntries(fields.map((k) => [k, row?.f[k]?.v ?? defaults[k]!])));
  const [from, setFrom] = useState(() => Object.fromEntries(fields.map((k) => [k, row?.f[k]?.exact ?? ""])));
  const [values, setValues] = useState(original);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const set = (k: string, v: string) => setValues((old) => ({ ...old, [k]: v }));

  const send = (edits: RowEdit[], text: string) =>
    start(async () => {
      const r = await settle(editRows(list, edits));
      if (r.ok) return onDone(r.warning ?? text);
      if (r.reason === "conflict") {
        const byHeader = Object.fromEntries(Object.entries(LISTS[list].columns).map(([k, h]) => [h, k]));
        const mine = r.conflicts.filter((c) => c.id === row!.id);
        setFrom((f) => ({ ...f, ...Object.fromEntries(mine.map((c) => [byHeader[c.column]!, c.theirsExact])) }));
        const others = mine.length < r.conflicts.length;
        return setError(
          `${conflictText(r)} ${others ? "Close this and try again." : "Save again to replace it with yours."}`,
        );
      }
      setError(r.message);
    });

  const submit = (extra: RowEdit[] = []) => {
    setError("");
    if (!row) {
      return start(async () => {
        const r = await settle(createRow(list, values));
        if (r.ok) onDone(r.warning ?? "Added");
        else setError(r.message);
      });
    }
    const edits = fields
      .filter((k) => values[k] !== original[k])
      .map((k) => ({ id: row.id, field: k, from: from[k]!, to: values[k]! }));
    if (!edits.length && !extra.length) return onDone("");
    send([...edits, ...extra], "Saved");
  };
  const remove = () => send([{ id: row!.id, field: "status", from: row!.f.status!.exact, to: "Removed" }], "Removed");
  return { values, original, set, error, busy, submit, remove };
}
