import { normalize } from "../times";
import type { DayEvent } from "./model";

/** The day and minute at the wedding, wherever the phone thinks it is. */
export function clock(timeZone: string, date: string, now = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  const minutes = Number(p.hour) * 60 + Number(p.minute);
  const today = `${p.year}-${p.month}-${p.day}`;
  // Until 4 AM it's still the night before.
  const late = minutes < 240;
  const day = late ? new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10) : today;
  return { isDay: day === date, daysLeft: Math.round((Date.parse(date) - Date.parse(day)) / 86_400_000), minutes: normalize(minutes) };
}

/** The latest event that has started and isn't over, and the next one to come. */
export function nowAndNext(events: DayEvent[], minutes: number) {
  const timed = events.filter((e) => e.start !== null).sort((a, b) => a.start! - b.start!);
  const nextIndex = timed.findIndex((e) => e.start! > minutes);
  const next = nextIndex < 0 ? null : timed[nextIndex]!;
  const started = nextIndex < 0 ? timed : timed.slice(0, nextIndex);
  const now = started.findLast((e) => !e.minutes || e.start! + e.minutes > minutes) ?? null;
  return { now, next };
}
