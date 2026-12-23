"use client";

import { useState, useTransition } from "react";
import { saveMeals } from "@/app/actions";

export function MealChoices({ meals, raw, onDone }: { meals: string[]; raw: string; onDone: () => void }) {
  const [value, setValue] = useState(meals.join("\n"));
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  return (
    <form
      className="mt-4 rounded-xl border border-gold/60 bg-white p-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const result = await saveMeals(raw, value.split("\n")).catch(() => ({
            ok: false as const,
            message: "That didn't go through. Reload to check before retrying.",
          }));
          if (result.ok) onDone();
          else setError(result.message);
        });
      }}
    >
      <label className="text-sm font-semibold">
        Meal choices, one per line
        <textarea
          className="field mt-1 max-w-sm py-2 font-normal"
          rows={7}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <p className="mt-1 text-sm text-ink-soft">
        Guests keep a meal you remove or rename here, marked &quot;not on list&quot;, until you change it.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-burgundy">
          {error}
        </p>
      )}
      <div className="mt-4 flex gap-3">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save choices"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
