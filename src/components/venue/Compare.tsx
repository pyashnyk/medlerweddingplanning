"use client";

import Link from "next/link";
import { useState } from "react";
import { findProblems } from "@/lib/venue/geometry";
import { stats, type Layout, type RoomName, type RoomSize, type SeatGuest } from "@/lib/venue/model";
import { RoomPlan } from "./RoomPlan";

export function Compare({
  layouts,
  rooms,
  guests,
}: {
  layouts: Layout[];
  rooms: Record<RoomName, RoomSize>;
  guests: SeatGuest[];
}) {
  // Start with two versions of the same room when there are any.
  const [ids, setIds] = useState<[string, string]>(() => {
    const last = layouts.at(-1)!;
    const mate = layouts.findLast((l) => l !== last && l.room === last.room) ?? layouts.find((l) => l !== last) ?? last;
    return [mate.id, last.id];
  });
  const byId = new Map(guests.map((g) => [g.id, g]));
  const pair = ids.map((id) => layouts.find((l) => l.id === id)!);
  const sums = pair.map((l) => ({ ...stats(l.plan, guests), problems: findProblems(l.plan.items, l.room, rooms[l.room]).length }));
  const tableOf = (l: Layout, guestId: string) => {
    const seat = l.plan.seats.find((s) => s.guestId === guestId);
    return seat ? (l.plan.items.find((i) => i.id === seat.tableId)?.label ?? "A table") : null;
  };
  const moved = guests
    .map((g) => ({ g, at: pair.map((l) => tableOf(l, g.id)) }))
    .filter(({ at }) => at[0] !== at[1]);
  const rows: [string, (s: (typeof sums)[number]) => number][] = [
    ["Tables", (s) => s.tables],
    ["Table seats", (s) => s.tableSeats],
    ["Seated", (s) => s.seated],
    ["Open seats", (s) => s.open],
    ["Attending, no seat", (s) => s.unseated.length],
    ["Row chairs", (s) => s.chairs],
    ["Things to check", (s) => s.problems],
  ];

  return (
    <>
      <Link href="/venue" className="text-sm font-semibold text-emerald underline underline-offset-4">
        All layouts
      </Link>
      <h1 className="font-display text-4xl font-semibold text-emerald">Compare layouts</h1>
      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        {pair.map((l, n) => (
          <div key={n} className="min-w-0">
            <select
              className="field"
              aria-label={n ? "Second layout" : "First layout"}
              value={l.id}
              onChange={(e) => setIds(n ? [ids[0], e.target.value] : [e.target.value, ids[1]])}
            >
              {layouts.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} ({x.room})
                </option>
              ))}
            </select>
            <div className="mt-3 border border-gold/60 bg-cream p-1">
              <RoomPlan
                plan={l.plan}
                room={l.room}
                size={rooms[l.room]}
                guests={byId}
                problems={findProblems(l.plan.items, l.room, rooms[l.room])}
                title={`${l.name} floor plan`}
              />
            </div>
          </div>
        ))}
      </div>
      <table className="mt-8 w-full max-w-2xl text-left">
        <thead className="border-b border-gold">
          <tr>
            <th className="py-2 pr-3 font-semibold">&nbsp;</th>
            {pair.map((l, n) => (
              <th key={n} className="py-2 pr-3 text-right font-semibold">
                {l.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-cream-deep">
          {rows.map(([label, f]) => (
            <tr key={label}>
              <th className="py-2 pr-3 font-normal">{label}</th>
              {sums.map((s, n) => (
                <td key={n} className={`py-2 pr-3 text-right tabular-nums ${f(sums[0]!) !== f(sums[1]!) ? "font-semibold" : ""}`}>
                  {f(s)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <h2 className="mt-8 font-display text-2xl font-semibold">Guests at different tables</h2>
      {moved.length === 0 ? (
        <p className="mt-1">Everyone is at the same table in both.</p>
      ) : (
        <ul className="mt-2 max-w-2xl divide-y divide-cream-deep">
          {moved.map(({ g, at }) => (
            <li key={g.id} className="grid grid-cols-3 gap-3 py-2">
              <span className="font-semibold">{g.name}</span>
              {at.map((t, n) => (
                <span key={n} className={t ? "" : "text-ink-soft"}>
                  {t ?? "No seat"}
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
