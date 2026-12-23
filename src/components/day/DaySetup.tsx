"use client";

import { useState, useTransition } from "react";
import { startDay } from "@/app/day-actions";
import { useReady } from "../useReady";

export function DaySetup({ tabs, date, place }: { tabs: string[]; date: string; place: string }) {
  const ready = useReady();
  const [message, setMessage] = useState("");
  const [busy, start] = useTransition();
  return (
    <fieldset disabled={!ready} className="min-w-0 max-w-2xl">
      <h1 className="font-display text-4xl font-semibold text-emerald">Set up your wedding day</h1>
      <p className="mt-3">Nothing changes until you press the button. The site will add these tabs to your sheet:</p>
      <ul className="mt-3 list-disc space-y-1 pl-5">
        {tabs.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <p className="mt-3">
        You&apos;ll start with common events and music moments in a usual order. Only the ceremony gets a time. Change or
        remove anything.
      </p>
      <form
        className="mt-6 grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          start(async () => {
            const r = await startDay(String(f.get("date")), String(f.get("time")), String(f.get("place"))).catch(() => ({
              ok: false as const,
              message: "That didn't go through. Reload to check before retrying.",
            }));
            if (!r.ok) setMessage(r.message);
          });
        }}
      >
        <label className="text-sm font-semibold">
          Wedding date
          <input name="date" type="date" required defaultValue={date} className="field mt-1 font-normal" />
        </label>
        <label className="text-sm font-semibold">
          Ceremony starts
          <input name="time" type="time" required defaultValue="16:30" className="field mt-1 font-normal" />
        </label>
        <label className="text-sm font-semibold sm:col-span-2">
          Venue and address
          <input name="place" maxLength={200} defaultValue={place} className="field mt-1 font-normal" />
        </label>
        {message && (
          <p role="alert" className="bg-burgundy-wash p-3 text-burgundy sm:col-span-2">
            {message}
          </p>
        )}
        <button className="btn btn-primary justify-self-start" disabled={busy}>
          {busy ? "Setting up…" : "Set up wedding day"}
        </button>
      </form>
    </fieldset>
  );
}
