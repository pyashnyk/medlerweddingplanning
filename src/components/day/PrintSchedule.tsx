"use client";

import { useState } from "react";
import { formatDay } from "@/lib/dates";
import { PARTS } from "@/lib/day/model";
import type { DayState } from "@/lib/day/store";
import { duration, formatTime } from "@/lib/times";

type Ready = Extract<DayState, { status: "ready" }>;

/** For the coordinator and vendors. Never includes the budget or guest list. */
export function PrintSchedule({ day }: { day: Ready }) {
  const [show, setShow] = useState({ Music: true, Contacts: false });
  const th = "border-b border-ink py-1 pr-3 text-left align-bottom font-semibold";
  const td = "py-1.5 pr-3 align-top";
  return (
    <main className="mx-auto max-w-4xl bg-white p-6 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap items-center gap-5 border-b border-gold pb-4 print:hidden">
        <a href="/wedding-day" className="flex min-h-10 items-center text-emerald underline underline-offset-4">
          Back
        </a>
        {(["Music", "Contacts"] as const).map((k) => (
          <label key={k} className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" className="size-5 accent-emerald" checked={show[k]} onChange={(e) => setShow({ ...show, [k]: e.target.checked })} />
            {k === "Contacts" ? "Include contacts and phone numbers" : "Include music"}
          </label>
        ))}
        <button className="btn btn-primary sm:ml-auto" onClick={() => window.print()}>
          Print or save as PDF
        </button>
      </div>
      <h1 className="font-display text-4xl font-semibold text-emerald">Wedding day schedule</h1>
      <p>{[day.info.date && formatDay(day.info.date), day.info.place].filter(Boolean).join(", ")}</p>

      <table className="mt-6 w-full border-collapse text-sm">
        <thead>
          <tr>
            {["Time", "Length", "Event", "Location", "In charge", "Notes"].map((h) => (
              <th key={h} className={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        {PARTS.map((part) => {
          const events = day.events.filter((e) => e.part === part);
          return events.length ? (
            <tbody key={part}>
              <tr className="break-after-avoid">
                <th colSpan={6} className="pb-1 pt-4 text-left font-display text-xl font-semibold">
                  {part}
                </th>
              </tr>
              {events.map((e) => (
                <tr key={e.id} className="break-inside-avoid border-b border-cream-deep">
                  <td className={`${td} whitespace-nowrap font-semibold tabular-nums`}>{e.start === null ? "TBD" : formatTime(e.start)}</td>
                  <td className={`${td} whitespace-nowrap`}>{e.minutes ? duration(e.minutes) : ""}</td>
                  <td className={td}>{e.title}</td>
                  <td className={td}>{e.location}</td>
                  <td className={td}>{e.person}</td>
                  <td className={td}>{e.notes}</td>
                </tr>
              ))}
            </tbody>
          ) : null;
        })}
      </table>

      {show.Music && (
        <>
          <h2 className="mt-8 break-after-avoid font-display text-2xl font-semibold">Music</h2>
          <table className="mt-2 w-full border-collapse text-sm">
            <thead>
              <tr>
                {["Moment", "Song", "Artist", "Played by", "Notes"].map((h) => (
                  <th key={h} className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {day.music.map((m) => (
                <tr key={m.id} className="break-inside-avoid border-b border-cream-deep">
                  <td className={td}>{m.title}</td>
                  <td className={td}>{m.song || "TBD"}</td>
                  <td className={td}>{m.artist}</td>
                  <td className={td}>{m.player}</td>
                  <td className={td}>{m.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {show.Contacts && (
        <>
          <h2 className="mt-8 break-after-avoid font-display text-2xl font-semibold">Contacts</h2>
          <table className="mt-2 w-full border-collapse text-sm">
            <thead>
              <tr>
                {["Name", "Role", "Phone", "Email"].map((h) => (
                  <th key={h} className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {day.contacts.map((c) => (
                <tr key={c.id} className="break-inside-avoid border-b border-cream-deep">
                  <td className={td}>{c.title}</td>
                  <td className={td}>{c.role}</td>
                  <td className={`${td} whitespace-nowrap`}>{c.phone}</td>
                  <td className={td}>{c.email}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </main>
  );
}
