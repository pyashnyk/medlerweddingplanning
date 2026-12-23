import { formatDay, serialToIso } from "../dates";
import { money } from "../money";
import { formatTime } from "../times";
import type { CellInput } from "./types";

/** How a value reads in the sheet, for the change log and the sample data. */
export function shown(input: CellInput): string {
  if (typeof input === "string") return input;
  if (typeof input === "number") return money(input);
  if (input.format === "date") return formatDay(serialToIso(input.num));
  if (input.format === "time") return formatTime(Math.round(input.num * 1440));
  if (input.format === "count") return String(input.num);
  return money(input.num);
}
