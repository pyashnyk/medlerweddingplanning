import { columnOf, type Op, type Tab } from "./types";

/** First column with nothing in it, header or data, and nothing after it. */
const firstFreeColumn = (tab: Tab) =>
  Math.max(0, ...tab.cells.map((r) => r.findLastIndex((c) => c.value !== "" || c.formula) + 1));

/** Finds each column, adding any that are missing to the right of everything else. */
export function placeColumns(ops: Op[], tab: Tab, wanted: string[]): Record<string, number> {
  let free = firstFreeColumn(tab);
  const at: Record<string, number> = {};
  for (const c of wanted) {
    const col = columnOf(tab, c);
    at[c] = col >= 0 ? col : free;
    if (col < 0) ops.push({ kind: "set", tab: tab.title, row: 0, col: free++, value: c });
  }
  // Sorting with a filter moves only the columns inside it, so it must cover these.
  const end = Math.max(...Object.values(at)) + 1;
  if (tab.filter && (tab.filter.range.endColumnIndex ?? Infinity) < end) {
    ops.push({ kind: "extendFilter", tab: tab.title, endColumn: end });
  }
  return at;
}
