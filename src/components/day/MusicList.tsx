"use client";

import { useState } from "react";
import { PARTS, safeLink, type DayData, type Music, type Part } from "@/lib/day/model";
import { Field, FormShell } from "./FormParts";
import { useRowForm, type Notify } from "./useSave";

export function MusicList({ day, notify }: { day: DayData; notify: Notify }) {
  const [open, setOpen] = useState<string | null>(null);
  const done = (text: string) => {
    setOpen(null);
    if (text) notify({ tone: "ok", text });
  };
  const chosen = day.music.filter((m) => m.song).length;
  const form = (music: Music | null, part: Part) => (
    <MusicForm music={music} part={part} day={day} onDone={done} onCancel={() => setOpen(null)} />
  );
  return (
    <>
      <p>
        {chosen} of {day.music.length} moments have a song.
      </p>
      <datalist id="players">
        {day.contacts.map((c) => (
          <option key={c.id} value={c.title}>
            {c.role}
          </option>
        ))}
      </datalist>
      {PARTS.map((part) => {
        const rows = day.music.filter((m) => m.part === part);
        if (!rows.length && open !== `new-${part}` && part !== "Reception") return null;
        return (
          <section key={part} className="mt-8" aria-label={`${part} music`}>
            <div className="flex min-h-11 items-center justify-between gap-3 border-b border-gold sprig">
              <h2 className="font-display text-2xl font-semibold text-emerald">{part}</h2>
              <button
                className="min-h-10 text-sm font-semibold text-emerald underline underline-offset-4"
                aria-label={`Add music to ${part}`}
                onClick={() => setOpen(`new-${part}`)}
              >
                Add moment
              </button>
            </div>
            <ul className="divide-y divide-cream-deep bg-white">
              {rows.map((m) =>
                open === m.id ? (
                  <li key={m.id}>{form(m, part)}</li>
                ) : (
                  <li key={m.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 p-3">
                    <p className="w-52 font-semibold">{m.title}</p>
                    <div className="min-w-0 flex-1 basis-52">
                      <p className={`break-words ${m.song ? "" : "text-ink-soft"}`}>
                        {m.song ? [m.song, m.artist].filter(Boolean).join(", ") : "No song yet"}
                      </p>
                      <p className="break-words text-sm text-ink-soft">
                        {[m.player && `Played by ${m.player}`, m.notes].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    {safeLink(m.link) && (
                      <a
                        href={safeLink(m.link)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-10 items-center text-sm font-semibold text-emerald underline underline-offset-4"
                      >
                        Listen
                      </a>
                    )}
                    <button
                      className="min-h-10 text-sm font-semibold text-emerald underline underline-offset-4"
                      aria-label={`Edit ${m.title} music`}
                      onClick={() => setOpen(m.id)}
                    >
                      Edit
                    </button>
                  </li>
                ),
              )}
              {open === `new-${part}` && <li>{form(null, part)}</li>}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function MusicForm({
  music,
  part,
  day,
  onDone,
  onCancel,
}: {
  music: Music | null;
  part: Part;
  day: DayData;
  onDone: (text: string) => void;
  onCancel: () => void;
}) {
  const form = useRowForm(
    "music",
    music,
    { title: "", song: "", artist: "", link: "", player: "", part, eventId: "", notes: "" },
    onDone,
  );
  return (
    <FormShell form={form} isNew={!music} onSubmit={() => form.submit()} onCancel={onCancel}>
      <Field label="Moment" name="title" form={form} slots={music?.f} required />
      <Field label="Song" name="song" form={form} slots={music?.f} autoFocus />
      <Field label="Artist" name="artist" form={form} slots={music?.f} />
      <Field label="Link" name="link" form={form} slots={music?.f} type="url" placeholder="https://" />
      <Field label="Who plays it" name="player" form={form} slots={music?.f} list="players" />
      <label className="text-sm font-semibold">
        Goes with
        <select className="field mt-1 font-normal" value={form.values.eventId} onChange={(e) => form.set("eventId", e.target.value)}>
          <option value="">No event</option>
          {day.events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-semibold">
        Part of the day
        <select className="field mt-1 font-normal" value={form.values.part} onChange={(e) => form.set("part", e.target.value)}>
          {PARTS.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <Field label="Notes" name="notes" form={form} slots={music?.f} placeholder="Start at 0:45, fade out" />
    </FormShell>
  );
}
