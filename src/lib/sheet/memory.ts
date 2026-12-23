import { formatDay, serialToIso } from "../dates";
import { money } from "../money";
import type { Cell, CellInput, Op, SheetGateway, Tab } from "./types";

export function toCell(input: CellInput): Cell {
  if (typeof input === "string") return { value: input };
  if (typeof input === "number") return { value: money(input), num: input };
  return {
    value: input.format === "money" ? money(input.num) : formatDay(serialToIso(input.num)),
    num: input.num,
  };
}

/** Stands in for Google Sheets with made-up data. Behaves the same way. */
export class MemoryGateway implements SheetGateway {
  tabs: Map<string, Tab>;

  constructor(
    tabs: Tab[],
    private onChange?: (tabs: Tab[]) => void,
  ) {
    this.tabs = new Map(structuredClone(tabs).map((t) => [t.title, t]));
  }

  async list() {
    return [...this.tabs.values()].map(({ title, sheetId }) => ({ title, sheetId }));
  }

  async read(titles: string[]): Promise<Map<string, Tab>> {
    return new Map(
      titles.flatMap((t) => (this.tabs.has(t) ? [[t, structuredClone(this.tabs.get(t)!)]] : [])),
    );
  }

  async apply(ops: Op[]): Promise<void> {
    const next = structuredClone(this.tabs);
    for (const op of ops) {
      if (op.kind === "addTab") {
        if (next.has(op.tab)) throw new Error(`The "${op.tab}" tab already exists.`);
        next.set(op.tab, {
          title: op.tab,
          sheetId: op.sheetId ?? next.size + 1000,
          rowCount: 1000,
          columnCount: op.headers.length,
          cells: [op.headers.map((value) => ({ value }))],
        });
        continue;
      }
      const tab = next.get(op.tab);
      if (!tab) throw new Error(`The "${op.tab}" tab was not found.`);
      if (op.kind === "append") {
        tab.cells.push(Array.from(op.values, (v) => toCell(v ?? "")));
      } else if (op.kind === "set") {
        const row = (tab.cells[op.row] ??= []);
        while (row.length < op.col) row.push({ value: "" });
        row[op.col] = toCell(op.value);
      } else if (op.kind === "replaceRows") {
        const extra = tab.cells.slice(1).map((r) => r.slice(op.columns));
        tab.cells = [
          tab.cells[0]!,
          ...Array.from({ length: Math.max(op.rows.length, extra.length) }, (_, n) => [
            ...Array.from({ length: op.columns }, (_, c) => toCell(op.rows[n]?.[c] ?? "")),
            ...(extra[n] ?? []),
          ]),
        ];
      } else if (op.kind === "renameTab") {
        if (next.has(op.to)) throw new Error(`The "${op.to}" tab already exists.`);
        next.delete(op.tab);
        next.set(op.to, { ...tab, title: op.to });
      } else if (tab.filter) {
        tab.filter.range.endColumnIndex = op.endColumn;
      }
    }
    this.tabs = next;
    this.onChange?.([...next.values()]);
  }
}
