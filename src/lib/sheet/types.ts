export type Cell = {
  /** What the sheet shows, such as "$1,200.00". */
  value: string;
  /** The underlying number, when there is one. Dates are day counts. */
  num?: number;
  formula?: string;
};

/** Text, a plain number, or a number that also sets how the cell is shown. */
export type CellInput = string | number | { num: number; format: "date" | "money" | "time" | "count" };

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
  | { kind: "set"; tab: string; row: number; col: number; value: CellInput }
  | { kind: "append"; tab: string; values: CellInput[] }
  | { kind: "addTab"; tab: string; headers: string[]; sheetId?: number }
  /** Replaces everything below the header in the first `columns` columns. */
  | { kind: "replaceRows"; tab: string; columns: number; rows: CellInput[][] }
  | { kind: "renameTab"; tab: string; to: string }
  | { kind: "extendFilter"; tab: string; endColumn: number };

export interface SheetGateway {
  /** Every tab in the sheet. */
  list(): Promise<{ title: string; sheetId: number }[]>;
  /** Always reads fresh. Tabs that don't exist are left out of the result. */
  read(titles: string[]): Promise<Map<string, Tab>>;
  /** Applies every operation, or none of them. Values are stored as plain text. */
  apply(ops: Op[]): Promise<void>;
}

export const cellAt = (tab: Tab, row: number, col: number): Cell =>
  tab.cells[row]?.[col] ?? { value: "" };

// Twelve digits is far finer than a cent or a second, and hides float noise.
const digits = (n: number) => String(Number(n.toPrecision(12)));
/** Compares numbers by their exact amount, not by how they're rounded on screen. */
export const exact = (cell: Cell): string => (cell.num === undefined ? cell.value.trim() : digits(cell.num));
export const exactInput = (input: CellInput): string =>
  typeof input === "string" ? input.trim() : digits(typeof input === "number" ? input : input.num);

/** Columns are always found by header name, so moving them is safe. */
export function columnOf(tab: Tab, header: string): number {
  const want = header.trim().toLowerCase();
  return (tab.cells[0] ?? []).findIndex((c) => c.value.trim().toLowerCase() === want);
}

export function rowValues(tab: Tab, valuesByHeader: Record<string, CellInput>): CellInput[] {
  const out: CellInput[] = [];
  for (const [header, value] of Object.entries(valuesByHeader)) {
    const col = columnOf(tab, header);
    if (col < 0) throw new Error(`The "${tab.title}" tab has no "${header}" column.`);
    out[col] = value;
  }
  return Array.from(out, (v) => v ?? "");
}
