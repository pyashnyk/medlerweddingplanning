"use client";

import { useMemo, useRef, useState } from "react";
import { findFlags, fitTimes, orderBetween, PARTS, type DayData, type DayEvent, type Part } from "@/lib/day/model";
import { duration, formatTime, fromInput, toInput } from "@/lib/times";
import { Field, FormShell } from "./FormParts";
import { SongLine } from "./SongLine";
import { useQuickSave, useRowForm, type Notify } from "./useSave";

export function Timeline({ day, notify }: { day: DayData; notify: Notify }) {
  const { events } = day;
  const [open, setOpen] = useState<string | null>(null);
  const [over, setOver] = useState<{ id: string; after: boolean } | null>(null);
  const dragging = useRef<DayEvent | null>(null);
  const { busy, save } = useQuickSave("event", notify);
  const flags = useMemo(() => findFlags(events), [events]);
  const flagged = new Map(flags.flatMap((f) => f.ids.map((id) => [id, f.level] as const)).reverse());

  /** Puts an event next to another one in the same part, changing only its own order number. */
  const moveTo = (e: DayEvent, target: DayEvent, after: boolean) => {
    if (e.id === target.id) return;
    const mates = events.filter((x) => x.part === target.part && x.id !== e.id);
    const at = mates.findIndex((x) => x.id === target.id) + (after ? 1 : 0);
    const order = orderBetween(mates[at - 1]?.order, mates[at]?.order);
    const edits = [{ id: e.id, field: "order", from: e.f.order!.exact, to: String(order) }];
    if (target.part !== e.part) edits.push({ id: e.id, field: "part", from: e.f.part!.exact, to: target.part });
    save(edits, `${e.title} moved`);
  };
  const step = (e: DayEvent, by: -1 | 1) => {
    const mates = events.filter((x) => x.part === e.part);
    const target = mates[mates.indexOf(e) + by];
    if (target) moveTo(e, target, by === 1);
  };
  const rowAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-event]");
    if (!el) return null;
    const box = el.getBoundingClientRect();
    return { id: el.dataset.event!, after: y > box.top + box.height / 2 };
  };

  const done = (text: string) => {
    setOpen(null);
    if (text) notify({ tone: "ok", text });
  };

  return (
    <>
      {flags.length > 0 && (
        <div className="mb-6 border-l-4 border-burgundy bg-white p-4" role="region" aria-label="Times to check">
          <h2 className="font-semibold text-burgundy">
            {flags.length} {flags.length === 1 ? "time" : "times"} to check
          </h2>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
            {flags.map((f) => (
              <li key={f.text} className={f.level === "overlap" ? "" : "text-burgundy"}>
                {f.text}
              </li>
            ))}
          </ul>
        </div>
      )}
      <datalist id="people">
        {day.contacts.map((c) => (
          <option key={c.id} value={c.title}>
            {c.role}
          </option>
        ))}
      </datalist>
      <datalist id="places">
        {[...new Set(["Main Hall", "Atrium", ...events.map((e) => e.location)])].filter(Boolean).map((l) => (
          <option key={l} value={l} />
        ))}
      </datalist>

      {PARTS.map((part) => {
        const mates = events.filter((e) => e.part === part);
        const jumbled = flags.some((f) => f.level === "order" && f.ids.every((id) => mates.some((m) => m.id === id)));
        return (
          <section key={part} className="mt-8 first:mt-0" aria-label={part}>
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-3 border-b border-gold sprig">
              <h2 className="font-display text-2xl font-semibold text-emerald">{part}</h2>
              <div className="flex gap-5">
                {jumbled && (
                  <button
                    className="min-h-10 text-sm font-semibold text-burgundy underline underline-offset-4"
                    disabled={busy}
                    onClick={() =>
                      save(
                        fitTimes(mates).flatMap(({ id, start }) => {
                          const e = mates.find((m) => m.id === id)!;
                          return e.start === start ? [] : [{ id, field: "start", from: e.f.start!.exact, to: toInput(start) }];
                        }),
                        "Times now follow the listed order",
                      )
                    }
                  >
                    Set times to match this order
                  </button>
                )}
                <button
                  className="min-h-10 text-sm font-semibold text-emerald underline underline-offset-4"
                  aria-label={`Add event to ${part}`}
                  onClick={() => setOpen(`new-${part}`)}
                >
                  Add event
                </button>
              </div>
            </div>
            <ul className="divide-y divide-cream-deep bg-white">
              {mates.map((e, i) =>
                open === e.id ? (
                  <li key={e.id}>
                    <EventForm event={e} part={part} events={events} onDone={done} onCancel={() => setOpen(null)} />
                  </li>
                ) : (
                  <li
                    key={e.id}
                    data-event={e.id}
                    className={`grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-2 py-2 pr-3 sm:grid-cols-[2.5rem_7.5rem_minmax(0,1fr)_auto] ${
                      over?.id === e.id ? (over.after ? "shadow-[inset_0_-3px_0_#b8923f]" : "shadow-[inset_0_3px_0_#b8923f]") : ""
                    }`}
                  >
                    <span
                      className="row-span-2 flex min-h-11 cursor-grab touch-none select-none items-center justify-center text-ink-soft sm:row-span-1"
                      aria-hidden
                      title="Drag to reorder"
                      onPointerDown={(ev) => {
                        if (!busy) {
                          dragging.current = e;
                          ev.currentTarget.setPointerCapture(ev.pointerId);
                        }
                      }}
                      onPointerMove={(ev) => dragging.current && setOver(rowAt(ev.clientX, ev.clientY))}
                      onPointerCancel={() => {
                        dragging.current = null;
                        setOver(null);
                      }}
                      onPointerUp={(ev) => {
                        const spot = rowAt(ev.clientX, ev.clientY);
                        const target = spot && events.find((x) => x.id === spot.id);
                        if (dragging.current && target) moveTo(dragging.current, target, spot.after);
                        dragging.current = null;
                        setOver(null);
                      }}
                    >
                      <svg width="14" height="18" viewBox="0 0 14 18" fill="currentColor">
                        {[3, 9, 15].flatMap((y) => [3, 11].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.6" />))}
                      </svg>
                    </span>
                    <p className="tabular-nums">
                      <span className={`font-semibold ${e.start === null ? "font-normal text-ink-soft" : ""}`}>
                        {e.start === null ? "No time yet" : formatTime(e.start)}
                      </span>
                      {e.minutes && <span className="ml-2 text-sm text-ink-soft sm:ml-0 sm:block">{duration(e.minutes)}</span>}
                    </p>
                    <div className="col-start-2 min-w-0 sm:col-start-3 sm:row-start-1">
                      <p className="break-words font-semibold">
                        {e.title}
                        {flagged.has(e.id) && (
                          <span className={`ml-2 text-sm ${flagged.get(e.id) === "overlap" ? "text-ink-soft" : "text-burgundy"}`}>
                            {flagged.get(e.id) === "order" ? "Out of order" : "Overlaps"}
                          </span>
                        )}
                      </p>
                      <p className="break-words text-sm text-ink-soft">{[e.location, e.person, e.notes].filter(Boolean).join(" · ")}</p>
                      <SongLine day={day} event={e} />
                    </div>
                    <div className="col-start-3 row-span-2 row-start-1 flex flex-wrap items-center justify-end gap-1 sm:col-start-4 sm:row-span-1">
                      <button className="btn btn-quiet px-2.5" disabled={busy || i === 0} aria-label={`Move ${e.title} up`} onClick={() => step(e, -1)}>
                        ↑
                      </button>
                      <button
                        className="btn btn-quiet px-2.5"
                        disabled={busy || i === mates.length - 1}
                        aria-label={`Move ${e.title} down`}
                        onClick={() => step(e, 1)}
                      >
                        ↓
                      </button>
                      <button
                        className="min-h-10 px-2 text-sm font-semibold text-emerald underline underline-offset-4"
                        aria-label={`Edit ${e.title}`}
                        onClick={() => setOpen(e.id)}
                      >
                        Edit
                      </button>
                    </div>
                  </li>
                ),
              )}
              {open === `new-${part}` && (
                <li>
                  <EventForm event={null} part={part} events={events} onDone={done} onCancel={() => setOpen(null)} />
                </li>
              )}
              {mates.length === 0 && open !== `new-${part}` && <li className="p-3 text-sm text-ink-soft">Nothing here yet.</li>}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function EventForm({
  event,
  part,
  events,
  onDone,
  onCancel,
}: {
  event: DayEvent | null;
  part: Part;
  events: DayEvent[];
  onDone: (text: string) => void;
  onCancel: () => void;
}) {
  const form = useRowForm(
    "event",
    event,
    { title: "", start: "", minutes: "", part, location: "", person: "", overlap: "", notes: "" },
    onDone,
  );
  const [shift, setShift] = useState(false);
  const was = event?.start ?? null;
  const now = fromInput(form.values.start!);
  const by = was !== null && now !== null ? now - was : 0;
  const later = event ? events.slice(events.indexOf(event) + 1).filter((e) => e.start !== null && !e.f.start!.formula) : [];

  return (
    <FormShell
      form={form}
      isNew={!event}
      onCancel={onCancel}
      onSubmit={() =>
        form.submit(
          shift && by
            ? later.map((e) => ({ id: e.id, field: "start", from: e.f.start!.exact, to: toInput(e.start! + by) }))
            : [],
        )
      }
    >
      <Field label="Event" name="title" form={form} slots={event?.f} wide required autoFocus />
      <Field label="Starts" name="start" form={form} slots={event?.f} type="time" hint="Leave blank if undecided" />
      <Field label="Minutes" name="minutes" form={form} slots={event?.f} type="number" min={1} max={1440} step={1} hint="Needed to spot overlaps" />
      <Field label="Location" name="location" form={form} slots={event?.f} list="places" />
      <Field label="Person in charge" name="person" form={form} slots={event?.f} list="people" />
      <label className="text-sm font-semibold">
        Part of the day
        <select className="field mt-1 font-normal" value={form.values.part} onChange={(e) => form.set("part", e.target.value)}>
          {PARTS.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <Field label="Notes" name="notes" form={form} slots={event?.f} />
      <label className="flex min-h-10 items-center gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          className="size-5 accent-emerald"
          checked={form.values.overlap!.toLowerCase() === "yes"}
          onChange={(e) => form.set("overlap", e.target.checked ? "Yes" : "")}
        />
        It&apos;s fine for this to overlap other events
      </label>
      {by !== 0 && later.length > 0 && (
        <label className="flex min-h-10 items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" className="size-5 accent-emerald" checked={shift} onChange={(e) => setShift(e.target.checked)} />
          Move the {later.length} timed {later.length === 1 ? "event" : "events"} after this {duration(Math.abs(by))} {by > 0 ? "later" : "earlier"} too
        </label>
      )}
    </FormShell>
  );
}
