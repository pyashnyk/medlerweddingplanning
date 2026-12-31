"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { saveInfo } from "@/app/day-actions";
import type { DayState } from "@/lib/day/store";
import { formatDay } from "@/lib/dates";
import { useReady } from "../useReady";
import { ContactList } from "./ContactList";
import { MusicList } from "./MusicList";
import { Timeline } from "./Timeline";

type Ready = Extract<DayState, { status: "ready" }>;
const TABS = ["Timeline", "Music", "Contacts"] as const;

const weekday = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long" });

export function Planner({ day }: { day: Ready }) {
  const router = useRouter();
  const ready = useReady();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Timeline");
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);

  // Saved as one line, with the venue's name before the first comma.
  const [venue = "", ...rest] = day.info.place.split(",");
  const address = rest.join(",").trim();

  return (
    <fieldset disabled={!ready} className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-prose">
          <h1 className="font-display text-4xl font-semibold text-emerald">Schedule</h1>
          <p className="mt-1 text-ink-soft">
            Plan the day from start to finish. Under Timeline, add events, set their times and drag them into order. Keep
            your songs under Music and the people you may need to reach under Contacts. On the day, open Phone view, or use
            Print schedule to share the plan with vendors.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/print-schedule" className="btn btn-quiet" prefetch={false}>
            Print schedule
          </Link>
          <a href="/day" className="btn btn-primary">
            Phone view
          </a>
        </div>
      </div>
      <div className="mt-6 border-l-4 border-gold pl-4">
        <p className="font-display text-2xl font-semibold text-emerald">
          {day.info.date ? `${weekday(day.info.date)}, ${formatDay(day.info.date)}` : "No date yet"}
        </p>
        {venue && <p className="mt-1 break-words text-lg font-semibold">{venue}</p>}
        {address && <p className="break-words text-ink-soft">{address}</p>}
        <button
          className="min-h-10 text-sm font-semibold text-emerald underline underline-offset-4"
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
        >
          Edit date and venue
        </button>
      </div>
      {editing && <InfoForm key={day.info.dateExact + day.info.place} day={day} onDone={() => setEditing(false)} />}

      {day.issues.length > 0 && (
        <ul role="alert" className="mt-6 list-disc border-l-4 border-burgundy bg-white p-4 pl-8 text-sm">
          {day.issues.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      )}

      <div role="tablist" aria-label="Schedule sections" className="mt-6 flex gap-6 border-b border-gold">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={`min-h-11 border-b-4 ${tab === t ? "border-emerald font-semibold text-emerald" : "border-transparent"}`}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={tab} className="mt-6">
        {tab === "Timeline" && <Timeline day={day} notify={setNotice} />}
        {tab === "Music" && <MusicList day={day} notify={setNotice} />}
        {tab === "Contacts" && <ContactList contacts={day.contacts} notify={setNotice} />}
      </div>

      {notice?.text && (
        <div
          role="status"
          className={`fixed inset-x-4 bottom-4 z-10 mx-auto w-fit max-w-lg rounded px-4 py-3 text-sm text-white shadow-lg ${notice.tone === "bad" ? "bg-burgundy" : "bg-emerald-deep"}`}
        >
          <span>{notice.text}</span>
          <button className="ml-4 font-semibold underline underline-offset-4" onClick={() => setNotice(null)}>
            Close
          </button>
        </div>
      )}
    </fieldset>
  );
}

function InfoForm({ day, onDone }: { day: Ready; onDone: () => void }) {
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-3 rounded-xl border border-gold/60 bg-white p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => {
          const r = await saveInfo(
            { date: day.info.dateExact, place: day.info.place },
            { date: String(f.get("date")), place: String(f.get("place")) },
          ).catch(() => ({ ok: false as const, reason: "blocked" as const, message: "You seem to be offline." }));
          if (r.ok) onDone();
          else setError(r.reason === "conflict" ? "This changed in the sheet. Reload to see it." : r.message);
        });
      }}
    >
      <label className="text-sm font-semibold">
        Wedding date
        <input name="date" type="date" required defaultValue={day.info.date} className="field mt-1 font-normal" />
      </label>
      <label className="grow text-sm font-semibold">
        Venue and address
        <input name="place" maxLength={200} defaultValue={day.info.place} className="field mt-1 font-normal" />
      </label>
      <button className="btn btn-primary" disabled={busy}>
        {busy ? "Saving…" : "Save"}
      </button>
      {error && (
        <p role="alert" className="basis-full text-sm text-burgundy">
          {error}
        </p>
      )}
    </form>
  );
}
