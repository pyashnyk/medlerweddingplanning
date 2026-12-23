"use client";

import { useState, useTransition } from "react";
import { saveDueDates } from "@/app/actions";
import type { Line } from "@/lib/budget/model";
import { formatDay, readDay } from "@/lib/dates";
import { money } from "@/lib/money";
import { heading } from "./heading";
import { settle } from "./save";

/** One form for every category's final due date. */
export function DueDates({
  lines,
  onDone,
  onCancel,
}: {
  lines: Line[];
  onDone: (text: string) => void;
  onCancel: () => void;
}) {
  // Fixed when the form opens, so a refresh behind it can't hide a newer change.
  const [rows] = useState(() => lines.filter((l) => l.finalBill > 0 || l.finalDue.exact));
  const [from, setFrom] = useState(() => Object.fromEntries(rows.map((l) => [l.id, l.finalDue.exact])));
  const [dates, setDates] = useState(() => Object.fromEntries(rows.map((l) => [l.id, l.finalDue.value ?? ""])));
  const [newer, setNewer] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  const submit = () => {
    const edits = rows
      .filter((l) => dates[l.id] !== (l.finalDue.value ?? ""))
      .map((l) => ({ id: l.id, from: from[l.id]!, to: dates[l.id] || null }));
    if (!edits.length) return onCancel();
    start(async () => {
      const r = await settle(saveDueDates(edits));
      if (r.ok) return onDone(r.warning ?? (edits.length === 1 ? "Due date saved" : `${edits.length} due dates saved`));
      if (r.reason === "conflict") {
        setFrom((f) => ({ ...f, ...Object.fromEntries(r.conflicts.map((c) => [c.id, c.theirsExact])) }));
        setNewer(
          Object.fromEntries(
            r.conflicts.map((c) => {
              const n = Number(c.theirsExact);
              const day = readDay(c.theirsExact && !Number.isNaN(n) ? { value: "", num: n } : { value: c.theirs });
              return [c.id, day ? formatDay(day) : c.theirs || "blank"];
            }),
          ),
        );
        return setError("Nothing was saved, because the dates marked below changed in the sheet. Save again to use yours.");
      }
      setError(r.message);
    });
  };

  return (
    <form
      className="mt-4 rounded-xl border border-gold/60 bg-white p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <h3 className="font-display text-2xl font-semibold">Final due dates</h3>
      <p className="mt-1 text-sm text-ink-soft">Leave any you don&apos;t know blank. These save to your Budget tab.</p>
      <ul className="mt-3 divide-y divide-cream-deep">
        {rows.map((l) => (
          <li key={l.id} className="grid items-center gap-x-4 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_8rem_12rem]">
            <div className="min-w-0">
              <p className="break-words font-semibold">{heading(l.name, l.vendors).title}</p>
              <p className="text-sm text-ink-soft">{heading(l.name, l.vendors).sub ?? "No vendor yet"}</p>
              {newer[l.id] && <p className="text-sm text-burgundy">Now {newer[l.id]} in the sheet</p>}
              {l.finalDue.exact && !l.finalDue.value && (
                <p className="text-sm text-burgundy">The sheet says &quot;{l.finalDue.exact}&quot;</p>
              )}
            </div>
            <p className="tabular-nums sm:text-right">
              {money(l.finalBill)}
              {l.quoted.value === null && <span className="text-sm text-ink-soft sm:block"> estimate</span>}
            </p>
            <div>
              <input
                type="date"
                className="field"
                aria-label={`Final due date for ${l.name}`}
                disabled={l.finalDue.formula}
                value={dates[l.id]}
                onChange={(e) => setDates({ ...dates, [l.id]: e.target.value })}
              />
              {l.finalDue.formula && <p className="text-xs text-ink-soft">Set by a formula in your sheet</p>}
            </div>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-2 text-sm text-burgundy">
          {error}
        </p>
      )}
      <div className="mt-4 flex gap-3">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save due dates"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
