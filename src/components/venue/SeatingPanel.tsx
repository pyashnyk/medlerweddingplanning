"use client";

import { useState } from "react";
import type { Plan, SeatGuest, Stats } from "@/lib/venue/model";

export function SeatingPanel({
  sum,
  plan,
  guests,
  picked,
  onPick,
  onUnseat,
}: {
  sum: Stats;
  plan: Plan;
  guests: SeatGuest[];
  picked: string[];
  onPick: (ids: string[]) => void;
  onUnseat: (ids: string[]) => void;
}) {
  const [pending, setPending] = useState(false);
  const [query, setQuery] = useState("");
  const seated = new Set(plan.seats.map((s) => s.guestId));
  const q = query.trim().toLowerCase();
  const waiting = guests.filter(
    (g) =>
      !seated.has(g.id) &&
      (g.status === "Attending" || (pending && g.status === "Pending")) &&
      (!q || g.name.toLowerCase().includes(q) || g.household.toLowerCase().includes(q)),
  );
  const households = [...new Set(waiting.map((g) => g.household))];
  const byId = new Map(guests.map((g) => [g.id, g]));

  return (
    <section className="rounded-xl border border-gold/60 bg-white p-4" aria-label="Seating">
      <h2 className="font-display text-2xl font-semibold text-emerald">Seating</h2>
      <dl className="mt-1 grid grid-cols-2 gap-x-6 text-sm">
        {[
          ["Tables", sum.tables],
          ["Table seats", sum.tableSeats],
          ["Seated", sum.seated],
          ["Open seats", sum.open],
          ...(sum.chairs ? [["Row chairs", sum.chairs]] : []),
          ["Attending, no seat", sum.unseated.length],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2 border-b border-cream-deep py-1">
            <dt>{k}</dt>
            <dd className="font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>

      {sum.stale.length > 0 && (
        <div className="mt-4 bg-burgundy-wash p-3 text-sm">
          <p className="font-semibold text-burgundy">Seated, but not coming</p>
          <p>{sum.stale.map((s) => byId.get(s.guestId)?.name ?? "Someone no longer on the list").join(", ")}</p>
          <button className="btn btn-quiet mt-2" onClick={() => onUnseat(sum.stale.map((s) => s.guestId))}>
            Free {sum.stale.length === 1 ? "this seat" : "these seats"}
          </button>
        </div>
      )}

      <h3 className="mt-4 font-semibold">Guests to seat</h3>
      <label className="flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" className="size-5 accent-emerald" checked={pending} onChange={(e) => setPending(e.target.checked)} />
        Include guests who haven&apos;t replied
      </label>
      <input
        type="search"
        className="field"
        placeholder="Find a guest"
        aria-label="Find a guest to seat"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {waiting.length === 0 && (
        <p className="mt-3 text-sm text-ink-soft">
          {q ? "No one matches." : "Everyone attending has a seat, or no one has said yes yet."}
        </p>
      )}
      <ul className="mt-3 max-h-96 space-y-3 overflow-auto">
        {households.map((h) => {
          const members = waiting.filter((g) => g.household === h);
          const all = members.every((g) => picked.includes(g.id));
          return (
            <li key={h}>
              {members.length > 1 && (
                <button
                  className="min-h-8 text-left text-sm font-semibold text-emerald underline underline-offset-4"
                  onClick={() => onPick(all ? [] : members.map((g) => g.id))}
                >
                  {all ? "Clear" : "Pick all"}: {h}
                </button>
              )}
              <div className="mt-1 flex flex-wrap gap-2">
                {members.map((g) => {
                  const on = picked.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      aria-pressed={on}
                      className={`min-h-10 rounded border px-3 text-left text-sm ${on ? "border-emerald bg-emerald text-white" : g.status === "Pending" ? "border-gold bg-[#fbf1d9]" : "border-[#cfc4ab] bg-white"}`}
                      onClick={() => onPick(on ? picked.filter((x) => x !== g.id) : [...picked, g.id])}
                    >
                      {g.name}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
