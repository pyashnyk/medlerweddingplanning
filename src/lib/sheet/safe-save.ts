import { formatDay, serialToIso } from "../dates";
import { money } from "../money";
import { cellAt, columnOf, exact, exactInput, type Cell, type CellInput, type Op, type SheetGateway, type Tab } from "./types";

export const LOG_TAB = "Site Change Log";
export const LOG_HEADERS = ["Time (UTC)", "Who", "Tab", "ID", "Column", "Before", "After"];

/** One cell to change, found by the row's permanent ID and never by row number. */
export type Edit = {
  tab: string;
  idColumn: string;
  id: string;
  column: string;
  /** What the person was looking at when they made the change. */
  from: string;
  to: CellInput;
  /** For amounts and dates: "from" is the exact number rather than the shown text. */
  numeric?: boolean;
};

export type Conflict = { id: string; column: string; theirs: string; yours: string; theirsExact: string };

export type SaveResult =
  | { ok: true; warning?: string }
  | { ok: false; reason: "conflict"; conflicts: Conflict[]; message: string }
  | { ok: false; reason: "blocked"; message: string };

const current = (edit: Edit, cell: Cell) => (edit.numeric ? exact(cell) : cell.value);
const wanted = (edit: Edit) => (typeof edit.to === "string" && !edit.numeric ? edit.to : exactInput(edit.to));

const blocked = (message: string): SaveResult => ({ ok: false, reason: "blocked", message });

export function rowsWithId(tab: Tab, idColumn: string, id: string): number[] {
  const col = columnOf(tab, idColumn);
  if (col < 0 || !id) return [];
  return tab.cells.flatMap((r, i) => (i > 0 && r[col]?.value.trim() === id ? [i] : []));
}

/** Readable text for the change log. */
export const shown = (input: CellInput): string =>
  typeof input === "string"
    ? input
    : typeof input === "object" && input.format === "date"
      ? formatDay(serialToIso(input.num))
      : money(typeof input === "number" ? input : input.num);

export function logOp(who: string, tab: string, id: string, column: string, before: string, after: string): Op {
  return {
    kind: "append",
    tab: LOG_TAB,
    values: [new Date().toISOString(), who, tab, id, column, before, after],
  };
}

// Saves from this server run one at a time, so the two of you can't interleave.
let queue: Promise<unknown> = Promise.resolve();
export function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}

/**
 * Saves all edits or none. Re-reads the sheet first, refuses to touch formulas,
 * and stops if a cell no longer holds what the person saw. Re-reads afterwards
 * because Google Sheets has no lock: someone can still sort or type in the
 * moment between the check and the write.
 */
export function saveEdits(gateway: SheetGateway, edits: Edit[], who: string): Promise<SaveResult> {
  return oneAtATime(async () => {
    const titles = [...new Set([...edits.map((e) => e.tab), LOG_TAB])];
    const before = await gateway.read(titles);
    const ops: Op[] = [];
    const conflicts: Conflict[] = [];

    if (!before.has(LOG_TAB)) ops.push({ kind: "addTab", tab: LOG_TAB, headers: LOG_HEADERS });

    const changed: Edit[] = [];
    for (const edit of edits) {
      const tab = before.get(edit.tab);
      if (!tab) return blocked(`The "${edit.tab}" tab is missing from the sheet.`);
      const col = columnOf(tab, edit.column);
      if (col < 0) return blocked(`The "${edit.column}" column is missing from "${edit.tab}".`);
      const rows = rowsWithId(tab, edit.idColumn, edit.id);
      if (rows.length === 0) return blocked(`${edit.id} is no longer in "${edit.tab}". Nothing was saved.`);
      if (rows.length > 1) {
        return blocked(`${edit.id} appears on ${rows.length} rows of "${edit.tab}". Fix the duplicate first.`);
      }
      const row = rows[0]!;
      const cell = cellAt(tab, row, col);
      if (cell.formula) {
        return blocked(`"${edit.column}" for ${edit.id} holds a formula, so the site won't overwrite it.`);
      }
      if (current(edit, cell) === wanted(edit)) continue;
      if (current(edit, cell) !== edit.from) {
        conflicts.push({ id: edit.id, column: edit.column, theirs: cell.value, yours: wanted(edit), theirsExact: exact(cell) });
        continue;
      }
      changed.push(edit);
      ops.push({ kind: "set", tab: edit.tab, row, col, value: edit.to });
      ops.push(logOp(who, edit.tab, edit.id, edit.column, cell.value, shown(edit.to)));
    }

    if (conflicts.length) {
      return {
        ok: false,
        reason: "conflict",
        conflicts,
        message: "This changed in the sheet after you opened the page. Nothing was saved.",
      };
    }
    if (changed.length === 0) return { ok: true };

    await gateway.apply(ops);

    const after = await gateway.read([...new Set(changed.map((e) => e.tab))]);
    const wrong = changed.filter((e) => {
      const tab = after.get(e.tab);
      const rows = tab ? rowsWithId(tab, e.idColumn, e.id) : [];
      return rows.length !== 1 || current(e, cellAt(tab!, rows[0]!, columnOf(tab!, e.column))) !== wanted(e);
    });
    return wrong.length === 0
      ? { ok: true }
      : {
          ok: true,
          warning: `The sheet was edited or sorted at the same moment. Check ${[
            ...new Set(wrong.map((e) => e.id)),
          ].join(", ")} in the sheet; "${LOG_TAB}" shows what the site wrote.`,
        };
  });
}
