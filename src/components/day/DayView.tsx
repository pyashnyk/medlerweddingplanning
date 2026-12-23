"use client";

import { useEffect, useState } from "react";
import { formatDay } from "@/lib/dates";
import { PARTS, safeLink, telLink } from "@/lib/day/model";
import type { DayState } from "@/lib/day/store";
import { clock, nowAndNext } from "@/lib/day/clock";
import { duration, formatTime } from "@/lib/times";
import { SongLine } from "./SongLine";

type Ready = Extract<DayState, { status: "ready" }>;

export function DayView({ day, timeZone, loadedAt }: { day: Ready; timeZone: string; loadedAt: string }) {
  const [tab, setTab] = useState<"Schedule" | "Music" | "People">("Schedule");
  const [at, setAt] = useState<ReturnType<typeof clock> | null>(null);
  const [offline, setOffline] = useState<"no" | "saving" | "ready">("no");

  useEffect(() => {
    const tick = () => setAt(clock(timeZone, day.info.date));
    tick();
    const timer = window.setInterval(tick, 15_000);
    return () => window.clearInterval(timer);
  }, [timeZone, day.info.date]);

  // Keep a copy on this phone for when there's no signal.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const heard = (e: MessageEvent) => e.data?.type === "kept" && setOffline("ready");
    navigator.serviceWorker.addEventListener("message", heard);
    if (navigator.onLine) {
      setOffline("saving");
      navigator.serviceWorker
        .register("/sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then((reg) => {
          const files = performance
            .getEntriesByType("resource")
            .map((e) => new URL(e.name))
            .filter((u) => u.origin === location.origin && u.pathname.startsWith("/_next/static/"))
            .map((u) => u.pathname + u.search);
          reg.active?.postMessage({ type: "keep", urls: ["/day", ...new Set(files)] });
        })
        .catch(() => setOffline("no"));
    } else setOffline("ready");
    return () => navigator.serviceWorker.removeEventListener("message", heard);
  }, []);

  const live = at?.isDay ? nowAndNext(day.events, at.minutes) : null;
  const personLink = (name: string) => day.contacts.find((c) => c.title && c.phone && name.toLowerCase().includes(c.title.toLowerCase()));

  return (
    <div className="mx-auto min-h-dvh max-w-xl pb-24">
      <header className="border-b-2 border-gold bg-emerald px-4 pb-5 pt-4 text-white">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span>{day.info.date && formatDay(day.info.date)}</span>
          <a href="/wedding-day" className="flex min-h-10 items-center underline underline-offset-4">
            Edit plan
          </a>
        </div>
        {live ? (
          <>
            <p className="mt-2 text-gold-light">Now, {formatTime(at!.minutes)}</p>
            <p className="font-display text-4xl font-semibold leading-tight" data-testid="now">
              {live.now?.title ?? "Nothing scheduled"}
            </p>
            {live.now && <p className="mt-1">{[live.now.location, live.now.person].filter(Boolean).join(" · ")}</p>}
            {live.next && (
              <p className="mt-4 border-t border-white/25 pt-3" data-testid="next">
                <span className="text-gold-light">Next in {duration(live.next.start! - at!.minutes)}: </span>
                <strong>{live.next.title}</strong>, {formatTime(live.next.start!)}
                {live.next.location && `, ${live.next.location}`}
              </p>
            )}
          </>
        ) : (
          <p className="mt-2 font-display text-4xl font-semibold leading-tight">
            {!at || !day.info.date
              ? "Wedding day"
              : at.daysLeft > 0
                ? `${at.daysLeft} ${at.daysLeft === 1 ? "day" : "days"} to go`
                : "Congratulations!"}
          </p>
        )}
        {day.info.place && (
          <a
            href={`https://maps.google.com/?q=${encodeURIComponent(day.info.place)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-block text-sm underline underline-offset-4"
          >
            {day.info.place}
          </a>
        )}
      </header>

      <main className="px-4 pt-4">
        {tab === "Schedule" &&
          PARTS.map((part) => {
            const events = day.events.filter((e) => e.part === part);
            if (!events.length) return null;
            return (
              <section key={part} className="mb-6" aria-label={part}>
                <h2 className="border-b border-gold font-display text-2xl font-semibold text-emerald">{part}</h2>
                <ol>
                  {events.map((e) => {
                    const isNow = live?.now?.id === e.id;
                    const past = Boolean(live && !isNow && e.start !== null && e.start + (e.minutes ?? 0) <= at!.minutes);
                    const contact = personLink(e.person);
                    return (
                      <li
                        key={e.id}
                        aria-current={isNow ? "time" : undefined}
                        className={`grid grid-cols-[5.25rem_minmax(0,1fr)] gap-x-3 border-b border-cream-deep py-3 ${isNow ? "-mx-4 border-l-4 border-l-gold bg-white px-3" : ""} ${past ? "text-ink-soft" : ""}`}
                      >
                        <p className="tabular-nums">
                          <span className="font-semibold">{e.start === null ? <span className="font-normal text-ink-soft">TBD</span> : formatTime(e.start)}</span>
                          {e.minutes && <span className="block text-sm text-ink-soft">{duration(e.minutes)}</span>}
                        </p>
                        <div className="min-w-0">
                          <p className="break-words text-lg font-semibold leading-snug">{e.title}</p>
                          {e.location && <p>{e.location}</p>}
                          {e.person && (
                            <p>
                              {contact ? (
                                <a href={telLink(contact.phone)} className="inline-flex min-h-10 items-center text-emerald underline underline-offset-4">
                                  Call {e.person}
                                </a>
                              ) : (
                                e.person
                              )}
                            </p>
                          )}
                          {e.notes && <p className="text-sm text-ink-soft">{e.notes}</p>}
                          <SongLine day={day} event={e} />
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}

        {tab === "Music" && (
          <ul>
            {day.music.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 border-b border-cream-deep py-3">
                <div className="min-w-0">
                  <p className="text-sm text-ink-soft">{m.title}</p>
                  <p className="break-words text-lg font-semibold leading-snug">
                    {m.song ? [m.song, m.artist].filter(Boolean).join(", ") : <span className="font-normal text-ink-soft">No song yet</span>}
                  </p>
                  <p className="text-sm text-ink-soft">{[m.player, m.notes].filter(Boolean).join(" · ")}</p>
                </div>
                {safeLink(m.link) && (
                  <a href={safeLink(m.link)!} target="_blank" rel="noopener noreferrer" className="btn btn-quiet" aria-label={`Play ${m.song || m.title}`}>
                    Play
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}

        {tab === "People" && (
          <ul>
            {day.contacts.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 border-b border-cream-deep py-3">
                <div className="min-w-0">
                  <p className="break-words text-lg font-semibold leading-snug">{c.title}</p>
                  <p className="text-sm text-ink-soft">{[c.role, c.notes].filter(Boolean).join(" · ")}</p>
                </div>
                {c.phone && (
                  <div className="flex shrink-0 gap-2">
                    <a href={telLink(c.phone)} className="btn btn-primary" aria-label={`Call ${c.title}`}>
                      Call
                    </a>
                    <a href={telLink(c.phone).replace("tel:", "sms:")} className="btn btn-quiet" aria-label={`Text ${c.title}`}>
                      Text
                    </a>
                  </div>
                )}
              </li>
            ))}
            {day.contacts.length === 0 && <li className="py-3 text-ink-soft">No contacts yet.</li>}
          </ul>
        )}
        <p className="mt-6 text-sm text-ink-soft" suppressHydrationWarning>
          Updated {new Date(loadedAt).toLocaleString("en-US", { timeZone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.{" "}
          <span data-testid="offline">
            {offline === "ready" ? "Saved on this phone, so it works without signal." : offline === "saving" ? "Saving a copy to this phone…" : ""}
          </span>
        </p>
      </main>

      <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 mx-auto grid max-w-xl grid-cols-3 border-t border-gold bg-cream pb-[env(safe-area-inset-bottom)]">
        {(["Schedule", "Music", "People"] as const).map((t) => (
          <button
            key={t}
            aria-current={tab === t ? "true" : undefined}
            className={`min-h-14 border-t-4 ${tab === t ? "border-emerald font-semibold text-emerald" : "border-transparent"}`}
            onClick={() => {
              setTab(t);
              window.scrollTo(0, 0);
            }}
          >
            {t}
          </button>
        ))}
      </nav>
    </div>
  );
}
