export type Cell = { value: string; formula?: string };

export type Tab = {
  title: string;
  sheetId: number;
  rowCount: number;
  columnCount: number;
  /** Row 0 is the header row. Rows may be shorter than the header. */
  cells: Cell[][];
  /** The tab's filter as Google returns it, kept whole so it can be extended. */
  filter?: { range: GridRange } & Record<string, unknown>;
};

export type GridRange = {
  sheetId?: number;
  startRowIndex?: number;
  endRowIndex?: number;
  startColumnIndex?: number;
  endColumnIndex?: number;
};

export type Op =
  | { kind: "set"; tab: string; row: number; col: number; value: string }
  | { kind: "append"; tab: string; values: string[] }
  | { kind: "addTab"; tab: string; headers: string[] }
  | { kind: "extendFilter"; tab: string; endColumn: number };

export interface SheetGateway {
  /** Always reads fresh. Tabs that don't exist are left out of the result. */
  read(titles: string[]): Promise<Map<string, Tab>>;
  /** Applies every operation, or none of them. Values are stored as plain text. */
  apply(ops: Op[]): Promise<void>;
}

export const cellAt = (tab: Tab, row: number, col: number): Cell =>
  tab.cells[row]?.[col] ?? { value: "" };

/** Columns are always found by header name, so moving them is safe. */
export function columnOf(tab: Tab, header: string): number {
  const want = header.trim().toLowerCase();
  return (tab.cells[0] ?? []).findIndex((c) => c.value.trim().toLowerCase() === want);
}

export function rowValues(tab: Tab, valuesByHeader: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [header, value] of Object.entries(valuesByHeader)) {
    const col = columnOf(tab, header);
    if (col < 0) throw new Error(`The "${tab.title}" tab has no "${header}" column.`);
    out[col] = value;
  }
  return Array.from(out, (v) => v ?? "");
}
