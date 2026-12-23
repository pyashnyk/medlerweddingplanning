import "server-only";
import { JWT } from "google-auth-library";
import type { Cell, GridRange, Op, SheetGateway, Tab } from "./types";

type Request = <T>(path: string, init?: { method: "POST"; data: unknown }) => Promise<T>;

type ApiSheet = {
  properties: {
    sheetId: number;
    title: string;
    gridProperties?: { rowCount?: number; columnCount?: number };
  };
  basicFilter?: { range: GridRange } & Record<string, unknown>;
  data?: {
    rowData?: {
      values?: { formattedValue?: string; userEnteredValue?: { formulaValue?: string } }[];
    }[];
  }[];
};

const quote = (title: string) => `'${title.replace(/'/g, "''")}'`;
// stringValue is stored literally, so typed text such as "=A1" can't become a formula.
const text = (value: string) => ({
  userEnteredValue: value === "" ? undefined : { stringValue: value },
});

export class GoogleSheetGateway implements SheetGateway {
  constructor(private request: Request) {}

  static fromEnv(): GoogleSheetGateway {
    const client = new JWT({
      email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
    const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      process.env.GOOGLE_SHEET_ID!.trim(),
    )}`;
    return new GoogleSheetGateway(async <T>(path: string, init?: { method: "POST"; data: unknown }) => {
      // Writes are not retried: a retry after a lost reply could add a row twice.
      const res = await client.request<T>({
        url: base + path,
        method: init?.method ?? "GET",
        data: init?.data,
        timeout: 20_000,
        retry: !init,
      });
      return res.data;
    });
  }

  private async metadata(): Promise<ApiSheet[]> {
    const fields = "sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)),basicFilter)";
    const res = await this.request<{ sheets: ApiSheet[] }>(`?fields=${encodeURIComponent(fields)}`);
    return res.sheets;
  }

  async read(titles: string[]): Promise<Map<string, Tab>> {
    const present = (await this.metadata()).filter((s) => titles.includes(s.properties.title));
    const out = new Map<string, Tab>();
    if (present.length === 0) return out;

    const params = new URLSearchParams({
      fields:
        "sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)),basicFilter,data(rowData(values(formattedValue,userEnteredValue))))",
    });
    for (const s of present) params.append("ranges", quote(s.properties.title));
    const res = await this.request<{ sheets: ApiSheet[] }>(`?${params}`);

    for (const s of res.sheets) {
      const cells: Cell[][] = (s.data?.[0]?.rowData ?? []).map((row) =>
        (row.values ?? []).map((c) => ({
          value: c.formattedValue ?? "",
          ...(c.userEnteredValue?.formulaValue ? { formula: c.userEnteredValue.formulaValue } : {}),
        })),
      );
      out.set(s.properties.title, {
        title: s.properties.title,
        sheetId: s.properties.sheetId,
        rowCount: s.properties.gridProperties?.rowCount ?? 0,
        columnCount: s.properties.gridProperties?.columnCount ?? 0,
        cells,
        filter: s.basicFilter,
      });
    }
    return out;
  }

  async apply(ops: Op[]): Promise<void> {
    if (ops.length === 0) return;
    const sheets = await this.metadata();
    const known = new Map(sheets.map((s) => [s.properties.title, s]));
    let nextId = Math.max(0, ...sheets.map((s) => s.properties.sheetId)) + 1;
    const requests: unknown[] = [];

    const find = (title: string) => {
      const sheet = known.get(title);
      if (!sheet) throw new Error(`The "${title}" tab was not found.`);
      return sheet;
    };
    const ensureColumns = (sheet: ApiSheet, needed: number) => {
      const grid = (sheet.properties.gridProperties ??= {});
      const have = grid.columnCount ?? 0;
      if (needed <= have) return;
      requests.push({
        appendDimension: {
          sheetId: sheet.properties.sheetId,
          dimension: "COLUMNS",
          length: needed - have,
        },
      });
      grid.columnCount = needed;
    };

    for (const op of ops) {
      if (op.kind === "addTab") {
        const sheetId = nextId++;
        const gridProperties = { rowCount: 1000, columnCount: op.headers.length, frozenRowCount: 1 };
        requests.push({ addSheet: { properties: { sheetId, title: op.tab, gridProperties } } });
        requests.push({
          updateCells: {
            start: { sheetId, rowIndex: 0, columnIndex: 0 },
            rows: [{ values: op.headers.map(text) }],
            fields: "userEnteredValue",
          },
        });
        known.set(op.tab, { properties: { sheetId, title: op.tab, gridProperties } });
        continue;
      }
      const sheet = find(op.tab);
      const sheetId = sheet.properties.sheetId;
      if (op.kind === "set") {
        ensureColumns(sheet, op.col + 1);
        requests.push({
          updateCells: {
            start: { sheetId, rowIndex: op.row, columnIndex: op.col },
            rows: [{ values: [text(op.value)] }],
            fields: "userEnteredValue",
          },
        });
      } else if (op.kind === "append") {
        ensureColumns(sheet, op.values.length);
        requests.push({
          appendCells: { sheetId, rows: [{ values: op.values.map(text) }], fields: "userEnteredValue" },
        });
      } else if (sheet.basicFilter) {
        ensureColumns(sheet, op.endColumn);
        const filter = {
          ...sheet.basicFilter,
          range: { ...sheet.basicFilter.range, sheetId, endColumnIndex: op.endColumn },
        } as Record<string, unknown>;
        // Google returns criteria in two forms but accepts only one of them.
        if (filter.filterSpecs) delete filter.criteria;
        requests.push({ setBasicFilter: { filter } });
      }
    }
    // One batchUpdate: Google applies all of these or none.
    await this.request(":batchUpdate", { method: "POST", data: { requests } });
  }
}
