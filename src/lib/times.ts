/**
 * Times are minutes after midnight on the wedding day. Anything before 4 AM
 * belongs to the end of the night, so 12:30 AM sorts after 11 PM.
 */
const DAY = 1440;
const NIGHT_ENDS = 4 * 60;
const wrap = (m: number) => ((m % DAY) + DAY) % DAY;
export const normalize = (m: number) => (wrap(m) < NIGHT_ENDS ? wrap(m) + DAY : wrap(m));

export function formatTime(minutes: number): string {
  const m = wrap(Math.round(minutes));
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "16:30", as time inputs use. */
export const toInput = (minutes: number) => {
  const m = wrap(minutes);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
export function fromInput(v: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v);
  return m ? normalize(Number(m[1]) * 60 + Number(m[2])) : null;
}
/** Google stores a time as a fraction of a day. */
export const toFraction = (minutes: number) => wrap(minutes) / DAY;

export function readTime(cell: { value: string; num?: number }): number | null {
  if (cell.num !== undefined) return cell.num >= 0 && cell.num < 2 ? normalize(Math.round(cell.num * DAY)) : null;
  const m = /^(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?m\.?$/i.exec(cell.value.trim());
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) return fromInput(cell.value.trim());
  return normalize((Number(m[1]) % 12) * 60 + Number(m[2] ?? 0) + (m[3]!.toLowerCase() === "p" ? 720 : 0));
}

export const duration = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h} hr`, m && `${m} min`].filter(Boolean).join(" ") || "0 min";
};
