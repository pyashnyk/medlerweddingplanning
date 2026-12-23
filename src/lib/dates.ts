/** Days are passed around as "2027-05-01". Google Sheets counts days from Dec 30, 1899. */
const DAY = 86_400_000;
const EPOCH = Date.UTC(1899, 11, 30);

export const serialToIso = (serial: number) =>
  new Date(EPOCH + Math.floor(serial) * DAY).toISOString().slice(0, 10);
export const isoToSerial = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - EPOCH) / DAY);

export function isIsoDay(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}

const pad = (n: number) => String(n).padStart(2, "0");
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Reads a date cell. Null when there's text we can't be sure is a full date. */
export function readDay(cell: { value: string; num?: number }): string | null {
  if (cell.num !== undefined) return cell.num > 36_000 && cell.num < 80_000 ? serialToIso(cell.num) : null;
  const v = cell.value.trim();
  if (isIsoDay(v)) return v;
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  let iso = m ? `${m[3]}-${pad(Number(m[1]))}-${pad(Number(m[2]))}` : "";
  m = /^([a-z]{3})[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/i.exec(v);
  if (m) iso = `${m[3]}-${pad(MONTHS.indexOf(m[1]!.toLowerCase()) + 1)}-${pad(Number(m[2]))}`;
  return isIsoDay(iso) ? iso : null;
}

export const formatDay = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export const addDays = (iso: string, days: number) => serialToIso(isoToSerial(iso) + days);

/** Today where the wedding is, not where the server is. */
export const today = (timeZone = process.env.TIME_ZONE || "America/Chicago", now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
