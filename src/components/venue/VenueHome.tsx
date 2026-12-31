"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { archive, newLayout, rename, saveRoom } from "@/app/venue-actions";
import { ROOMS, stats, type Layout, type RoomName, type RoomSize, type SeatGuest } from "@/lib/venue/model";
import { useReady } from "../useReady";
import { RoomPlan } from "./RoomPlan";

const offline = { ok: false, reason: "blocked", message: "That didn't go through. Reload to check before retrying." } as const;

export function VenueHome({
  layouts,
  rooms,
  guests,
  issues,
}: {
  layouts: Layout[];
  rooms: Record<RoomName, RoomSize>;
  guests: SeatGuest[];
  issues: string[];
}) {
  const ready = useReady();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const byId = new Map(guests.map((g) => [g.id, g]));
  const attending = guests.filter((g) => g.status === "Attending").length;

  return (
    <fieldset disabled={!ready} className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-prose">
          <h1 className="font-display text-4xl font-semibold text-emerald">Venue layouts</h1>
          <p className="mt-1 text-ink-soft">
            Arrange tables and seat guests for each part of the day. Open a layout to edit it, or compare two side by side.
          </p>
          <p className="mt-2 font-semibold">
            {attending} attending, {guests.length} invited
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {layouts.length > 1 && (
            <Link href="/venue/compare" className="btn btn-quiet">
              Compare layouts
            </Link>
          )}
          <button className="btn btn-primary" onClick={() => setAdding(!adding)} aria-expanded={adding}>
            New layout
          </button>
        </div>
      </div>

      {adding && (
        <form
          className="mt-4 grid gap-4 rounded-xl border border-gold/60 bg-white p-4 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            start(async () => {
              const r = await newLayout(
                String(f.get("name")),
                f.get("room") as RoomName,
                f.get("type") as Parameters<typeof newLayout>[2],
              ).catch(() => offline);
              if (r.ok) router.push(`/venue/${r.id}`);
              else setError(r.reason === "blocked" ? r.message : "Try again.");
            });
          }}
        >
          <label className="text-sm font-semibold">
            Name
            <input name="name" required maxLength={50} placeholder="Reception, long tables" className="field mt-1 font-normal" />
          </label>
          <label className="text-sm font-semibold">
            Room
            <select name="room" className="field mt-1 font-normal">
              {ROOMS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Start with
            <select name="type" className="field mt-1 font-normal">
              <option value="Reception">Reception tables</option>
              <option value="Ceremony">Ceremony chairs</option>
              <option value="Cocktail hour">Cocktail tables</option>
              <option value="Empty">An empty room</option>
            </select>
          </label>
          {error && (
            <p role="alert" className="text-sm text-burgundy sm:col-span-3">
              {error}
            </p>
          )}
          <button className="btn btn-primary justify-self-start" disabled={busy}>
            {busy ? "Creating…" : "Create layout"}
          </button>
        </form>
      )}

      {issues.length > 0 && (
        <ul role="alert" className="mt-6 list-disc border-l-4 border-burgundy bg-white p-4 pl-8 text-sm">
          {issues.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      )}

      {layouts.length === 0 && <p className="mt-8">No layouts yet. Press New layout to make one.</p>}
      <ul className="mt-8 grid gap-8 md:grid-cols-2">
        {layouts.map((l) => {
          const s = stats(l.plan, guests);
          return (
            <li key={l.id} className="min-w-0 overflow-hidden rounded-xl border border-gold/60 bg-white">
              <Link href={`/venue/${l.id}`} aria-label={`Open ${l.name}`} className="block bg-cream p-2">
                <RoomPlan plan={l.plan} room={l.room} size={rooms[l.room]} guests={byId} title={`${l.name} preview`} />
              </Link>
              <div className="p-4">
                <h2 className="font-display text-2xl font-semibold">
                  <Link href={`/venue/${l.id}`}>{l.name}</Link>
                </h2>
                <p className="text-sm text-ink-soft">
                  {[
                    l.room,
                    s.tableSeats && `${s.tables} tables, ${s.seated} of ${s.tableSeats} seats filled`,
                    s.chairs && `${s.chairs} chairs`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <LayoutActions layout={l} />
              </div>
            </li>
          );
        })}
      </ul>

      <section className="mt-12" aria-label="Room sizes">
        <h2 className="sprig font-display text-3xl font-semibold text-emerald">Room sizes</h2>
        <p className="mt-1 max-w-2xl">
          Walls, doors and bars stretch to fit the size you enter. Tables keep their real size, so check each layout
          afterwards.
        </p>
        <div className="mt-4 grid gap-6 md:grid-cols-2">
          {ROOMS.map((r) => (
            <RoomForm key={r + rooms[r].exact} room={r} size={rooms[r]} />
          ))}
        </div>
      </section>
    </fieldset>
  );
}

function LayoutActions({ layout: l }: { layout: Layout }) {
  const [mode, setMode] = useState<"rename" | "archive" | null>(null);
  const [name, setName] = useState(l.name);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const run = (work: () => Promise<{ ok: true } | { ok: false; message: string }>) =>
    start(async () => {
      const r = await work().catch(() => offline);
      if (r.ok) setMode(null);
      else setError(r.message);
    });
  return (
    <div className="mt-2 text-sm">
      {mode === null && (
        <div className="flex flex-wrap gap-5">
          <Link href={`/venue/${l.id}`} className="flex min-h-10 items-center font-semibold text-emerald underline underline-offset-4">
            Open
          </Link>
          <button className="min-h-10 text-emerald underline underline-offset-4" aria-label={`Rename ${l.name}`} onClick={() => setMode("rename")}>
            Rename
          </button>
          <button className="min-h-10 text-burgundy underline underline-offset-4" aria-label={`Archive ${l.name}`} onClick={() => setMode("archive")}>
            Archive
          </button>
        </div>
      )}
      {mode === "rename" && (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => rename(l.id, l.name, name));
          }}
        >
          <input className="field w-auto" aria-label="New name" required maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn btn-primary" disabled={busy}>
            Rename
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setMode(null)}>
            Cancel
          </button>
        </form>
      )}
      {mode === "archive" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="basis-full">It leaves the site, but its tab stays in your sheet.</span>
          <button className="btn border-burgundy bg-burgundy text-white" disabled={busy} onClick={() => run(() => archive(l.id))}>
            Archive layout
          </button>
          <button className="btn btn-quiet" onClick={() => setMode(null)}>
            Cancel
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-burgundy">
          {error}
        </p>
      )}
    </div>
  );
}

function RoomForm({ room, size }: { room: RoomName; size: RoomSize }) {
  const [message, setMessage] = useState("");
  const [busy, start] = useTransition();
  return (
    <form
      className="rounded-xl border border-gold/60 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => {
          const r = await saveRoom(room, size.exact, Number(f.get("w")), Number(f.get("d")), f.get("measured") === "on").catch(() => offline);
          setMessage(
            r.ok ? "" : r.reason === "conflict" ? `The sheet now says ${r.conflicts[0]?.theirs}. Reload to see it.` : r.message,
          );
        });
      }}
    >
      <h3 className="font-semibold">
        {room}
        {!size.measured && <span className="ml-2 font-normal text-burgundy">Approximate</span>}
      </h3>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <label className="text-sm font-semibold">
          Left to right (ft)
          <input name="w" type="number" step="0.01" min={10} max={300} required defaultValue={size.w} className="field mt-1 font-normal" />
        </label>
        <label className="text-sm font-semibold">
          Top to bottom (ft)
          <input name="d" type="number" step="0.01" min={10} max={300} required defaultValue={size.d} className="field mt-1 font-normal" />
        </label>
      </div>
      <label className="mt-2 flex min-h-10 items-center gap-2 text-sm">
        <input name="measured" type="checkbox" className="size-5 accent-emerald" defaultChecked={size.measured} />
        These are real measurements from the venue
      </label>
      {message && (
        <p role="alert" className="text-sm text-burgundy">
          {message}
        </p>
      )}
      <button className="btn btn-quiet mt-1" disabled={busy} aria-label={`Save ${room} size`}>
        {busy ? "Saving…" : "Save size"}
      </button>
    </form>
  );
}
