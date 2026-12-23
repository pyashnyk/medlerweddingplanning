import { expect, it, vi } from "vitest";
import { GoogleSheetGateway } from "@/lib/sheet/google";

const sheet = {
  properties: { sheetId: 7, title: "It's a tab", gridProperties: { rowCount: 9, columnCount: 3 } },
  basicFilter: { range: { sheetId: 7, endColumnIndex: 3 }, criteria: { "1": {} }, filterSpecs: [{ columnIndex: 1 }] },
};

it("reads values and formulas", async () => {
  const request = vi.fn(async () => ({
    sheets: [
      {
        ...sheet,
        data: [{ rowData: [{ values: [{ formattedValue: "$5", userEnteredValue: { formulaValue: "=A1" } }, {}] }, {}] }],
      },
    ],
  }));
  const tab = (await new GoogleSheetGateway(request as never).read(["It's a tab", "Missing"])).get("It's a tab")!;
  expect(tab.cells).toEqual([[{ value: "$5", formula: "=A1" }, { value: "" }], []]);
  expect(decodeURIComponent((request.mock.calls as unknown[][])[1]![0] as string)).toContain("'It''s+a+tab'");
});

it("sends one all-or-nothing request, storing text literally", async () => {
  const calls: { path: string; init?: { data: { requests: Record<string, any>[] } } }[] = [];
  const request = async (path: string, init?: any) => {
    calls.push({ path, init });
    return { sheets: [structuredClone(sheet)] };
  };
  await new GoogleSheetGateway(request as never).apply([
    { kind: "set", tab: "It's a tab", row: 2, col: 4, value: "=HACK()" },
    { kind: "set", tab: "It's a tab", row: 2, col: 0, value: "" },
    { kind: "extendFilter", tab: "It's a tab", endColumn: 5 },
    { kind: "addTab", tab: "New", headers: ["A", "B"] },
    { kind: "append", tab: "New", values: ["1", "2"] },
  ]);
  const posts = calls.filter((c) => c.init);
  expect(posts).toHaveLength(1);
  const r = posts[0]!.init!.data.requests;
  expect(r.map((x) => Object.keys(x)[0])).toEqual([
    "appendDimension",
    "updateCells",
    "updateCells",
    "setBasicFilter",
    "addSheet",
    "updateCells",
    "appendCells",
  ]);
  expect(r[0]!.appendDimension.length).toBe(2);
  expect(r[1]!.updateCells.rows[0].values[0]).toEqual({ userEnteredValue: { stringValue: "=HACK()" } });
  expect(r[3]!.setBasicFilter.filter).toEqual({
    range: { sheetId: 7, endColumnIndex: 5 },
    filterSpecs: [{ columnIndex: 1 }],
  });
  expect(r[6]!.appendCells.sheetId).toBe(8);
});
