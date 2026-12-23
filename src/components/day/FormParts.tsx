"use client";

import { useState, type ReactNode } from "react";
import type { Slot } from "@/lib/day/model";

export function Field({
  label,
  name,
  form,
  slots,
  wide,
  hint,
  ...input
}: {
  label: string;
  name: string;
  form: { values: Record<string, string>; set: (k: string, v: string) => void };
  slots?: Record<string, Slot>;
  wide?: boolean;
  hint?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "form" | "name">) {
  const formula = slots?.[name]?.formula;
  return (
    <label className={`text-sm font-semibold ${wide ? "sm:col-span-2" : ""}`}>
      {label}
      <input
        className="field mt-1 font-normal"
        value={form.values[name]}
        onChange={(e) => form.set(name, e.target.value)}
        maxLength={1000}
        {...input}
        disabled={formula}
      />
      {(formula || hint) && (
        <span className="font-normal text-ink-soft">{formula ? "Set by a formula in your sheet" : hint}</span>
      )}
    </label>
  );
}

export function FormShell({
  form,
  isNew,
  onSubmit,
  onCancel,
  children,
}: {
  form: { error: string; busy: boolean; remove: () => void };
  isNew: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  const [removing, setRemoving] = useState(false);
  return (
    <form
      className="grid gap-4 rounded-xl border border-gold bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {children}
      {form.error && (
        <p role="alert" className="text-sm text-burgundy sm:col-span-full">
          {form.error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-full">
        <button className="btn btn-primary" disabled={form.busy}>
          {form.busy ? "Saving…" : isNew ? "Add" : "Save"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Cancel
        </button>
        {!isNew &&
          (removing ? (
            <span className="flex flex-wrap items-center gap-3 text-sm sm:ml-auto">
              Its row stays in your sheet, marked Removed.
              <button type="button" className="btn border-burgundy bg-burgundy text-white" disabled={form.busy} onClick={form.remove}>
                Remove
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="min-h-10 text-sm text-burgundy underline underline-offset-4 sm:ml-auto"
              onClick={() => setRemoving(true)}
            >
              Remove
            </button>
          ))}
      </div>
    </form>
  );
}
