"use client";

import { useState, useTransition } from "react";
import { setPriority } from "@/app/dashboard-actions";
import { PRIORITIES, type Priority } from "@/lib/dashboard/priority";
import { useReady } from "../useReady";

const TONE: Record<Priority, string> = {
  High: "border-burgundy bg-burgundy-wash text-burgundy",
  Medium: "border-gold bg-[#fbf1d9] text-ink",
  Low: "border-[#cfc4ab] bg-white text-ink-soft",
};

export function PriorityPicker({ task, id, value, saved }: { task: string; id: string; value: Priority; saved: string }) {
  const ready = useReady();
  const [choice, setChoice] = useState<Priority | null>(null);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const shown = choice ?? value;
  return (
    <span className="shrink-0 text-right">
      <select
        aria-label={`Priority for ${task}`}
        className={`min-h-9 rounded-lg border px-2 text-sm font-semibold ${TONE[shown]}`}
        disabled={!ready || busy}
        value={shown}
        onChange={(e) => {
          const to = e.target.value as Priority;
          setChoice(to);
          setError("");
          start(async () => {
            const r = await setPriority(id, saved, to).catch(() => ({ ok: false as const, reason: "blocked" as const, message: "You seem to be offline." }));
            start(() => {
              setChoice(null);
              if (!r.ok) setError(r.reason === "conflict" ? "Just changed by someone else. Reload to see it." : r.message);
            });
          });
        }}
      >
        {PRIORITIES.map((p) => (
          <option key={p} className="bg-white text-ink">
            {p}
          </option>
        ))}
      </select>
      {error && (
        <span role="alert" className="block max-w-40 text-xs text-burgundy">
          {error}
        </span>
      )}
    </span>
  );
}
