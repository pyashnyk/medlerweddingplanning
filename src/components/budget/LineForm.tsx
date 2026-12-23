"use client";

import { useState, useTransition } from "react";
import { saveLine, type LineEdit } from "@/app/actions";
import { LINE_COLUMNS, type Line, type LineField } from "@/lib/budget/model";
import { parseMoney } from "@/lib/money";
import { conflictText, settle } from "./save";

const amountText = (n: number | null) => (n === null ? "" : n.toFixed(2));

export function LineForm({
  line,
  onDone,
  onCancel,
}: {
  line: Line;
  onDone: (text: string) => void;
  onCancel: () => void;
}) {
  // Fixed when the form opens, so a refresh behind it can't hide a newer change.
  const [original] = useState(() => ({
    estimated: amountText(line.estimated.value),
    quoted: amountText(line.quoted.value),
    finalDue: line.finalDue.value ?? "",
  }));
  const [from, setFrom] = useState<Record<string, string>>(() => ({
    estimated: line.estimated.exact,
    quoted: line.quoted.exact,
    finalDue: line.finalDue.exact,
  }));
  const [values, setValues] = useState(original);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  const submit = () => {
    const edits: LineEdit[] = [];
    for (const field of ["estimated", "quoted", "finalDue"] as const) {
      if (values[field] === original[field]) continue;
      if (field === "finalDue") {
        edits.push({ field, from: from[field]!, to: values[field] || null });
        continue;
      }
      const amount = values[field].trim() ? parseMoney(values[field]) : null;
      if (values[field].trim() && amount === null) return setError("Enter amounts like 1250 or 1,250.50.");
      edits.push({ field, from: from[field]!, to: amount });
    }
    if (!edits.length) return onCancel();
    start(async () => {
      const r = await settle(saveLine(line.id, edits));
      if (r.ok) return onDone(r.warning ?? "Saved");
      if (r.reason === "conflict") {
        const byColumn = Object.fromEntries(Object.entries(LINE_COLUMNS).map(([f, c]) => [c, f as LineField]));
        setFrom((f) => ({ ...f, ...Object.fromEntries(r.conflicts.map((c) => [byColumn[c.column]!, c.theirsExact])) }));
        return setError(`${conflictText(r)} Save again to replace it with yours.`);
      }
      setError(r.message);
    });
  };

  const field = (key: "estimated" | "quoted", label: string) => (
    <label className="text-sm font-semibold">
      {label}
      <input
        className="field mt-1 font-normal"
        inputMode="decimal"
        disabled={line[key].formula}
        value={values[key]}
        onChange={(e) => setValues({ ...values, [key]: e.target.value })}
      />
      {line[key].formula && <span className="font-normal text-ink-soft">Set by a formula in your sheet</span>}
    </label>
  );

  return (
    <form
      className="mt-4 grid gap-4 rounded-xl border border-gold/60 bg-white p-4 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {field("estimated", "Estimated cost")}
      {field("quoted", "Actual cost")}
      <label className="text-sm font-semibold">
        Final due date
        <input
          type="date"
          className="field mt-1 font-normal"
          disabled={line.finalDue.formula}
          value={values.finalDue}
          onChange={(e) => setValues({ ...values, finalDue: e.target.value })}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-burgundy sm:col-span-3">
          {error}
        </p>
      )}
      <div className="flex gap-3 sm:col-span-3">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
