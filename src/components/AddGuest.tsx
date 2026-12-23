"use client";

import { useState, useTransition } from "react";
import { createGuest } from "@/app/actions";
import type { Household } from "@/lib/guests/model";

export function AddGuest({ households, onDone }: { households: Household[]; onDone: () => void }) {
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  return (
    <form
      className="mt-4 grid gap-4 rounded-xl border border-gold/60 bg-white p-5 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => {
          const result = await createGuest({
            name: String(f.get("name")),
            category: String(f.get("category")),
            side: String(f.get("side")),
            under21: f.get("under21") === "on",
            household: String(f.get("household")),
          }).catch(() => ({ ok: false as const, message: "That didn't go through. Reload to check before retrying." }));
          if (result.ok) onDone();
          else setError(result.message);
        });
      }}
    >
      <label className="text-sm font-semibold">
        Name
        <input name="name" required maxLength={120} className="field mt-1 font-normal" autoFocus />
      </label>
      <label className="text-sm font-semibold">
        Household
        <select name="household" className="field mt-1 font-normal" defaultValue="new">
          <option value="new">Start a new household</option>
          {households.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-semibold">
        Category
        <input name="category" maxLength={80} placeholder="Friend, Extended family…" className="field mt-1 font-normal" />
      </label>
      <label className="text-sm font-semibold">
        Bride or groom&apos;s side
        <select name="side" className="field mt-1 font-normal">
          <option>Bride</option>
          <option>Groom</option>
        </select>
      </label>
      <label className="flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" name="under21" className="size-5 accent-emerald" /> Under 21
      </label>
      {error && (
        <p role="alert" className="text-sm text-burgundy sm:col-span-2">
          {error}
        </p>
      )}
      <div className="flex gap-3 sm:col-span-2">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Adding…" : "Add to guest list"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
