import { describe, expect, it } from "vitest";
import { decodeJarRow } from "../sync/jar-codecs";
import { type FakeReply, fakeFetch, type RecordedCall } from "./fake-fetch";
import { columnLetter, createGoogleSheets, quoteTab } from "./google-sheets";
import {
  ASSET_PRICES_RANGE,
  ASSET_PRICES_TAB,
  CATEGORIES_TAB,
  CHECKPOINTS_RANGE,
  CHECKPOINTS_TAB,
  GOAL_CYCLE_MARKS_RANGE,
  GOAL_CYCLE_MARKS_TAB,
  INCOME_RULES_RANGE,
  INCOME_RULES_TAB,
  INVESTMENT_ENTRIES_RANGE,
  INVESTMENT_ENTRIES_TAB,
  INVESTMENTS_RANGE,
  INVESTMENTS_TAB,
  JAR_BILL_MARKS_RANGE,
  JAR_BILL_MARKS_TAB,
  JAR_BILLS_RANGE,
  JAR_BILLS_TAB,
  JAR_CATEGORIES_RANGE,
  JAR_CATEGORIES_TAB,
  JAR_ENTRIES_RANGE,
  JAR_ENTRIES_TAB,
  JAR_OVERRIDES_RANGE,
  JAR_OVERRIDES_TAB,
  JARS_RANGE,
  JARS_TAB,
  LOAN_ENTRIES_RANGE,
  LOAN_ENTRIES_TAB,
  LOANS_RANGE,
  LOANS_TAB,
  SHEET_TAB_SPECS,
  SYNC_LOG_TAB,
  TRANSACTION_DISPLAY_COLUMNS,
  TRANSACTIONS_TAB,
} from "./specs";
import type { TokenProvider } from "./token-provider";

const ID = "sheet/id 1";
const BASE = "https://sheets.googleapis.com/v4/spreadsheets/sheet%2Fid%201";

function setup(handler: (c: RecordedCall) => FakeReply) {
  let invalidated = 0;
  const tokens: TokenProvider = {
    getAccessToken: async () => "T0KEN",
    invalidate: () => {
      invalidated++;
    },
  };
  const f = fakeFetch(handler);
  const sheets = createGoogleSheets({
    spreadsheetId: ID,
    tokens,
    fetch: f.fetch,
  });
  return { sheets, calls: f.calls, invalidated: () => invalidated };
}

describe("specs", () => {
  it("transactions header = display columns A-D + the 8 machine columns E-L", () => {
    expect(TRANSACTION_DISPLAY_COLUMNS).toEqual([
      "Ngày",
      "Phân loại",
      "Ghi chú",
      "Số tiền",
    ]);
    expect(TRANSACTIONS_TAB.header).toEqual([
      "Ngày",
      "Phân loại",
      "Ghi chú",
      "Số tiền",
      "id",
      "category_id",
      "occurred_at",
      "amount",
      "updated_at",
      "deleted_at",
      "origin",
      "note",
    ]);
    expect(TRANSACTIONS_TAB.header).toHaveLength(12);
  });
  it("categories and sync_log headers match sync-protocol §2", () => {
    expect(CATEGORIES_TAB.header.join("|")).toBe(
      "id|name|type|icon|color|sort_order|updated_at|deleted_at|origin",
    );
    expect(SYNC_LOG_TAB.header.join("|")).toBe(
      "at|origin|device_id|pulled|pushed|conflicts|duration_ms|status|error",
    );
    expect(SHEET_TAB_SPECS.map((s) => s.title)).toEqual([
      "transactions",
      "categories",
      "sync_log",
      "balance_checkpoints",
      "loans",
      "loan_entries",
      "jars",
      "jar_categories",
      "jar_entries",
      "income_rules",
      "jar_overrides",
      "investments",
      "investment_entries",
      "asset_prices",
      "jar_bills",
      "jar_bill_marks",
      "goal_cycle_marks",
    ]);
  });
  it("loans / loan_entries / jar tabs: display columns + *_SYNC_COLUMNS (ADR 19, 20)", () => {
    expect(JARS_TAB.header.join("|")).toBe(
      "Tên|Loại|Hũ mẹ|id|name|icon|color|kind|parent_id|start_date|target|deadline|feed_bps|status|sort_order|updated_at|deleted_at|origin|feed_monthly|renew_months|cycle_start|monthly_limit",
    );
    expect(JAR_CATEGORIES_TAB.header.join("|")).toBe(
      "Danh mục|Hũ|id|category_id|jar_id|updated_at|deleted_at|origin",
    );
    expect(JAR_ENTRIES_TAB.header.join("|")).toBe(
      "Hũ|Loại|Số tiền|id|jar_id|kind|amount|occurred_at|source_tx_id|transfer_group|note|updated_at|deleted_at|origin",
    );
    expect(INCOME_RULES_TAB.header.join("|")).toBe(
      "Tên|Danh mục thu|id|name|category_ids|lines|auto_apply|sort_order|updated_at|deleted_at|origin",
    );
    expect(JAR_OVERRIDES_TAB.header.join("|")).toBe(
      "Hũ|id|transaction_id|jar_id|updated_at|deleted_at|origin",
    );
    expect(LOANS_TAB.header.join("|")).toBe(
      "Người|Chiều|Còn nợ|id|direction|person|note|due_date|updated_at|deleted_at|origin",
    );
    expect(LOAN_ENTRIES_TAB.header.join("|")).toBe(
      "Người|Loại|Số tiền|id|loan_id|kind|amount|occurred_at|note|updated_at|deleted_at|origin",
    );
    // each read range ends exactly at the last header column
    for (const [tab, range] of [
      [JARS_TAB, JARS_RANGE],
      [JAR_CATEGORIES_TAB, JAR_CATEGORIES_RANGE],
      [JAR_ENTRIES_TAB, JAR_ENTRIES_RANGE],
      [INCOME_RULES_TAB, INCOME_RULES_RANGE],
      [JAR_OVERRIDES_TAB, JAR_OVERRIDES_RANGE],
      [LOANS_TAB, LOANS_RANGE],
      [LOAN_ENTRIES_TAB, LOAN_ENTRIES_RANGE],
      [CHECKPOINTS_TAB, CHECKPOINTS_RANGE],
    ] as const) {
      expect(range).toBe(`${tab.title}!A:${columnLetter(tab.header.length)}`);
    }
  });
  it("investment tabs: A–C display + *_SYNC_COLUMNS, ranges end at the last column (ADR 21)", () => {
    expect(INVESTMENTS_TAB.header.join("|")).toBe(
      "Tên|Sản phẩm|Tiệm|id|asset|product|provider|name|note|sort_order|updated_at|deleted_at|origin",
    );
    expect(INVESTMENT_ENTRIES_TAB.header.join("|")).toBe(
      "Vị thế|Loại|Số tiền|id|investment_id|kind|qty_milli|amount|occurred_at|note|updated_at|deleted_at|origin",
    );
    expect(ASSET_PRICES_TAB.header.join("|")).toBe(
      "Ngày|Tiệm · sản phẩm|Giá mua vào|id|provider|product|date|buy|sell|fetched_at|updated_at|deleted_at|origin",
    );
    for (const [tab, range] of [
      [INVESTMENTS_TAB, INVESTMENTS_RANGE],
      [INVESTMENT_ENTRIES_TAB, INVESTMENT_ENTRIES_RANGE],
      [ASSET_PRICES_TAB, ASSET_PRICES_RANGE],
    ] as const) {
      expect(range).toBe(`${tab.title}!A:${columnLetter(tab.header.length)}`);
    }
  });
  it("tab khoản cố định / bỏ qua kỳ: cột A hiển thị + *_SYNC_COLUMNS, range A:M / A:I / A:I (ADR 24, 25)", () => {
    expect(JAR_BILLS_TAB.header.join("|")).toBe(
      "Hũ|id|jar_id|name|amount|due_day|category_id|start_month|end_month|sort_order|updated_at|deleted_at|origin",
    );
    expect(JAR_BILL_MARKS_TAB.header.join("|")).toBe(
      "Khoản|id|bill_id|month|kind|transaction_id|updated_at|deleted_at|origin",
    );
    expect(GOAL_CYCLE_MARKS_TAB.header.join("|")).toBe(
      "Mục tiêu|id|jar_id|cycle_start|cycle_deadline|kind|updated_at|deleted_at|origin",
    );
    expect([
      JAR_BILLS_RANGE,
      JAR_BILL_MARKS_RANGE,
      GOAL_CYCLE_MARKS_RANGE,
    ]).toEqual(["jar_bills!A:M", "jar_bill_marks!A:I", "goal_cycle_marks!A:I"]);
    for (const [tab, range] of [
      [JAR_BILLS_TAB, JAR_BILLS_RANGE],
      [JAR_BILL_MARKS_TAB, JAR_BILL_MARKS_RANGE],
      [GOAL_CYCLE_MARKS_TAB, GOAL_CYCLE_MARKS_RANGE],
    ] as const) {
      expect(range).toBe(`${tab.title}!A:${columnLetter(tab.header.length)}`);
    }
  });
  it("balance_checkpoints header: A–C display, D–J machine (ADR 17)", () => {
    expect(CHECKPOINTS_TAB.header.join("|")).toBe(
      "Ngày|Số dư|Ghi chú|id|at|amount|updated_at|deleted_at|origin|note",
    );
    expect(CHECKPOINTS_RANGE).toBe("balance_checkpoints!A:J");
  });
});

describe("helpers", () => {
  it("columnLetter", () => {
    expect([1, 9, 12, 26, 27, 52, 53].map(columnLetter)).toEqual([
      "A",
      "I",
      "L",
      "Z",
      "AA",
      "AZ",
      "BA",
    ]);
  });
  it("quoteTab escapes quotes", () => {
    expect(quoteTab("it's")).toBe("'it''s'");
  });
});

describe("batchGet", () => {
  it("GETs all ranges with UNFORMATTED_VALUE and bearer auth", async () => {
    const { sheets, calls } = setup(() => ({
      status: 200,
      json: {
        valueRanges: [
          { range: "transactions!A1:L2", values: [["a", 1, true]] },
          { range: "categories!A1:I1" },
        ],
      },
    }));
    const out = await sheets.batchGet(["transactions!A:L", "categories!A:I"]);
    expect(out).toEqual([
      { range: "transactions!A1:L2", values: [["a", 1, true]] },
      { range: "categories!A1:I1", values: [] },
    ]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("GET");
    expect(calls[0]?.headers.Authorization).toBe("Bearer T0KEN");
    expect(calls[0]?.url).toBe(
      `${BASE}/values:batchGet?ranges=transactions!A%3AL&ranges=categories!A%3AI&valueRenderOption=UNFORMATTED_VALUE`,
    );
  });
  it("makes no request for an empty list", async () => {
    const { sheets, calls } = setup(() => ({ status: 500 }));
    expect(await sheets.batchGet([])).toEqual([]);
    expect(calls).toHaveLength(0);
  });
  it("BAD_RESPONSE on wrong count or cell types", async () => {
    const a = setup(() => ({ status: 200, json: { valueRanges: [] } }));
    await expect(a.sheets.batchGet(["x!A:A"])).rejects.toMatchObject({
      kind: "BAD_RESPONSE",
    });
    const b = setup(() => ({
      status: 200,
      json: { valueRanges: [{ range: "x", values: [[{ nested: 1 }]] }] },
    }));
    await expect(b.sheets.batchGet(["x!A:A"])).rejects.toMatchObject({
      kind: "BAD_RESPONSE",
    });
  });
});

describe("batchUpdate / append", () => {
  it("batchUpdate posts RAW data", async () => {
    const { sheets, calls } = setup(() => ({ status: 200, json: {} }));
    await sheets.batchUpdate([
      { range: "transactions!E5:L5", values: [["id", 1]] },
    ]);
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.url).toBe(`${BASE}/values:batchUpdate`);
    expect(calls[0]?.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(calls[0]?.body ?? "")).toEqual({
      valueInputOption: "RAW",
      data: [{ range: "transactions!E5:L5", values: [["id", 1]] }],
    });
  });
  it("append uses RAW + INSERT_ROWS and encodes the range", async () => {
    const { sheets, calls } = setup(() => ({ status: 200, json: {} }));
    await sheets.append("sync_log!A:I", [["x", "y"]]);
    expect(calls[0]?.url).toBe(
      `${BASE}/values/sync_log!A%3AI:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    );
    expect(JSON.parse(calls[0]?.body ?? "")).toEqual({ values: [["x", "y"]] });
  });
  it("skip the request when there is nothing to write", async () => {
    const { sheets, calls } = setup(() => ({ status: 500 }));
    await sheets.batchUpdate([]);
    await sheets.append("transactions!A:L", []);
    expect(calls).toHaveLength(0);
  });
});

describe("error mapping", () => {
  const run = (status: number) =>
    setup(() => ({ status, json: { error: { status: "SOME_REASON" } } }))
      .sheets.batchGet(["a!A:A"])
      .catch((e: unknown) => e);

  it.each([
    [401, "AUTH", false],
    [403, "AUTH", false],
    [429, "RATE_LIMIT", true],
    [500, "SERVER", true],
    [503, "SERVER", true],
    [400, "BAD_RESPONSE", false],
    [404, "BAD_RESPONSE", false],
  ])("HTTP %i -> %s (retryable=%s)", async (status, kind, retryable) => {
    expect(await run(status)).toMatchObject({ kind, retryable, status });
  });

  it("includes the Google reason and clock hint on auth errors", async () => {
    const e = (await run(403)) as Error;
    expect(e.message).toMatch(/SOME_REASON/);
    expect(e.message).toMatch(/đồng hồ/);
  });

  it("invalidates the cached token on 401 only", async () => {
    const a = setup(() => ({ status: 401 }));
    await a.sheets.batchGet(["a!A:A"]).catch(() => undefined);
    expect(a.invalidated()).toBe(1);
    const b = setup(() => ({ status: 403 }));
    await b.sheets.batchGet(["a!A:A"]).catch(() => undefined);
    expect(b.invalidated()).toBe(0);
  });

  it("NETWORK when fetch throws, keeping the cause", async () => {
    const cause = new TypeError("offline");
    const { sheets } = setup(() => ({ throws: cause }));
    const e = await sheets.append("a!A:A", [["x"]]).catch((x: unknown) => x);
    expect(e).toMatchObject({ kind: "NETWORK", retryable: true });
    expect((e as Error).cause).toBe(cause);
  });

  it("BAD_RESPONSE when a 200 body is not JSON", async () => {
    const { sheets } = setup(() => ({ status: 200 }));
    await expect(
      sheets.batchUpdate([{ range: "a", values: [["x"]] }]),
    ).rejects.toMatchObject({
      kind: "BAD_RESPONSE",
    });
  });
});

describe("ensureTabs", () => {
  const meta = (...titles: string[]) => ({
    status: 200,
    json: {
      sheets: titles.map((title, i) => ({
        properties: { sheetId: i + 10, title },
      })),
    },
  });
  const headerRanges = (rows: Record<string, unknown[] | undefined>) => ({
    status: 200,
    json: {
      valueRanges: Object.entries(rows).map(([title, row]) => ({
        range: `${title}!A1:Z1`,
        ...(row ? { values: [row] } : {}),
      })),
    },
  });

  it("is a no-op (2 GETs, no writes) when all tabs exist with matching headers", async () => {
    const { sheets, calls } = setup((c) => {
      if (c.url.includes("values:batchGet")) {
        return headerRanges({
          transactions: [...TRANSACTIONS_TAB.header],
          categories: [...CATEGORIES_TAB.header],
          sync_log: [...SYNC_LOG_TAB.header],
          balance_checkpoints: [...CHECKPOINTS_TAB.header],
          loans: [...LOANS_TAB.header],
          loan_entries: [...LOAN_ENTRIES_TAB.header],
          jars: [...JARS_TAB.header],
          jar_categories: [...JAR_CATEGORIES_TAB.header],
          jar_entries: [...JAR_ENTRIES_TAB.header],
          income_rules: [...INCOME_RULES_TAB.header],
          jar_overrides: [...JAR_OVERRIDES_TAB.header],
          investments: [...INVESTMENTS_TAB.header],
          investment_entries: [...INVESTMENT_ENTRIES_TAB.header],
          asset_prices: [...ASSET_PRICES_TAB.header],
          jar_bills: [...JAR_BILLS_TAB.header],
          jar_bill_marks: [...JAR_BILL_MARKS_TAB.header],
          goal_cycle_marks: [...GOAL_CYCLE_MARKS_TAB.header],
        });
      }
      return meta(
        "transactions",
        "categories",
        "sync_log",
        "balance_checkpoints",
        "loans",
        "loan_entries",
        "jars",
        "jar_categories",
        "jar_entries",
        "income_rules",
        "jar_overrides",
        "investments",
        "investment_entries",
        "asset_prices",
        "jar_bills",
        "jar_bill_marks",
        "goal_cycle_marks",
        "Sheet1",
      );
    });
    const res = await sheets.ensureTabs(SHEET_TAB_SPECS);
    expect(res).toEqual({ created: [], initialized: [] });
    expect(calls.map((c) => c.method)).toEqual(["GET", "GET"]);
    expect(calls[0]?.url).toBe(
      `${BASE}?fields=sheets.properties(sheetId%2Ctitle)`.replace(
        "sheets.properties(sheetId%2Ctitle)",
        encodeURIComponent("sheets.properties(sheetId,title)"),
      ),
    );
    expect(decodeURIComponent(calls[1]?.url ?? "")).toContain(
      "ranges='transactions'!1:1&ranges='categories'!1:1&ranges='sync_log'!1:1&ranges='balance_checkpoints'!1:1",
    );
  });

  it("creates missing tabs frozen and writes their header", async () => {
    const { sheets, calls } = setup((c) => {
      if (
        c.url.endsWith(":batchUpdate") ||
        c.url.includes("values:batchUpdate")
      ) {
        return { status: 200, json: {} };
      }
      if (c.url.includes("values:batchGet")) {
        return headerRanges({ transactions: [...TRANSACTIONS_TAB.header] });
      }
      return meta("transactions");
    });
    // the first four tabs (the structure is the same for every tab)
    const res = await sheets.ensureTabs(SHEET_TAB_SPECS.slice(0, 4));
    expect(res).toEqual({
      created: ["categories", "sync_log", "balance_checkpoints"],
      initialized: [],
    });
    const structural = calls.find((c) => c.url === `${BASE}:batchUpdate`);
    expect(JSON.parse(structural?.body ?? "")).toEqual({
      requests: [
        {
          addSheet: {
            properties: {
              title: "categories",
              gridProperties: { frozenRowCount: 1 },
            },
          },
        },
        {
          addSheet: {
            properties: {
              title: "sync_log",
              gridProperties: { frozenRowCount: 1 },
            },
          },
        },
        {
          addSheet: {
            properties: {
              title: "balance_checkpoints",
              gridProperties: { frozenRowCount: 1 },
            },
          },
        },
      ],
    });
    const values = calls.find((c) => c.url === `${BASE}/values:batchUpdate`);
    expect(JSON.parse(values?.body ?? "")).toEqual({
      valueInputOption: "RAW",
      data: [
        { range: "'categories'!A1:I1", values: [[...CATEGORIES_TAB.header]] },
        { range: "'sync_log'!A1:I1", values: [[...SYNC_LOG_TAB.header]] },
        {
          range: "'balance_checkpoints'!A1:J1",
          values: [[...CHECKPOINTS_TAB.header]],
        },
      ],
    });
  });

  it("creates everything on an empty spreadsheet without any header read", async () => {
    const { sheets, calls } = setup((c) =>
      c.method === "GET" ? meta("Sheet1") : { status: 200, json: {} },
    );
    const res = await sheets.ensureTabs(SHEET_TAB_SPECS);
    expect(res.created).toEqual([
      "transactions",
      "categories",
      "sync_log",
      "balance_checkpoints",
      "loans",
      "loan_entries",
      "jars",
      "jar_categories",
      "jar_entries",
      "income_rules",
      "jar_overrides",
      "investments",
      "investment_entries",
      "asset_prices",
      "jar_bills",
      "jar_bill_marks",
      "goal_cycle_marks",
    ]);
    expect(calls.some((c) => c.url.includes("values:batchGet"))).toBe(false);
    const values = calls.find((c) => c.url === `${BASE}/values:batchUpdate`);
    expect(JSON.parse(values?.body ?? "").data[0].range).toBe(
      "'transactions'!A1:L1",
    );
  });

  it("writes the header (and freezes) when a tab exists but row 1 is empty", async () => {
    const { sheets, calls } = setup((c) => {
      if (c.method === "POST") return { status: 200, json: {} };
      if (c.url.includes("values:batchGet"))
        return headerRanges({ categories: undefined });
      return meta("categories");
    });
    const res = await sheets.ensureTabs([CATEGORIES_TAB]);
    expect(res).toEqual({ created: [], initialized: ["categories"] });
    const structural = calls.find((c) => c.url === `${BASE}:batchUpdate`);
    expect(JSON.parse(structural?.body ?? "")).toEqual({
      requests: [
        {
          updateSheetProperties: {
            properties: { sheetId: 10, gridProperties: { frozenRowCount: 1 } },
            fields: "gridProperties.frozenRowCount",
          },
        },
      ],
    });
  });

  it("upgrades a prod jars header (… feed_monthly) by appending renew_months, cycle_start, monthly_limit", async () => {
    const oldHeader = JARS_TAB.header.slice(0, -3);
    const { sheets, calls } = setup((c) => {
      if (c.method === "POST") return { status: 200, json: {} };
      if (c.url.includes("values:batchGet")) {
        return headerRanges({ jars: oldHeader });
      }
      return meta("jars");
    });

    await expect(sheets.ensureTabs([JARS_TAB])).resolves.toEqual({
      created: [],
      initialized: [],
    });
    const write = calls.find((c) => c.url.includes("/values:batchUpdate"));
    expect(JSON.parse(write?.body ?? "")).toEqual({
      valueInputOption: "RAW",
      data: [
        {
          range: "'jars'!T1:V1",
          values: [["renew_months", "cycle_start", "monthly_limit"]],
        },
      ],
    });
  });

  it("upgrades an S-11 jars tab with existing data rows intact and feed_monthly = null on read", async () => {
    const oldHeader = JARS_TAB.header.slice(0, -4);
    const s11Row: (string | number)[] = [
      "Đồng hồ",
      "Mục tiêu",
      "Hưởng thụ",
      "00000000-0000-4000-8000-000000000002",
      "Đồng hồ",
      "savings",
      "#67D4F0",
      "goal",
      "00000000-0000-4000-8000-000000000001",
      "2026-11-01",
      8_000_000,
      "2027-12-01",
      4300,
      "active",
      1,
      "2026-11-30T00:00:00+07:00",
      "",
      "web",
    ];
    const grid: (string | number)[][] = [[...oldHeader], [...s11Row]];
    const { sheets, calls } = setup((c) => {
      if (c.method === "POST" && c.url.includes("/values:batchUpdate")) {
        const body = JSON.parse(c.body ?? "{}") as {
          data?: { range: string; values: (string | number)[][] }[];
        };
        for (const item of body.data ?? []) {
          if (item.range === "'jars'!S1:V1") {
            const firstRow = grid[0];
            item.values[0]?.forEach((cell, i) => {
              if (firstRow) firstRow[18 + i] = cell;
            });
          }
        }
        return { status: 200, json: {} };
      }
      if (c.url.includes("values:batchGet")) {
        if (c.url.includes("1%3A1")) {
          return headerRanges({ jars: grid[0] as string[] });
        }
        return {
          status: 200,
          json: {
            valueRanges: [
              { range: "jars!A1:S2", values: grid.map((r) => [...r]) },
            ],
          },
        };
      }
      return meta("jars");
    });

    await expect(sheets.ensureTabs([JARS_TAB])).resolves.toEqual({
      created: [],
      initialized: [],
    });
    const writes = calls.filter((c) => c.method === "POST");
    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0]?.body ?? "")).toEqual({
      valueInputOption: "RAW",
      data: [
        {
          range: "'jars'!S1:V1",
          values: [
            ["feed_monthly", "renew_months", "cycle_start", "monthly_limit"],
          ],
        },
      ],
    });
    expect(grid[1]).toEqual(s11Row);

    const [tabRange] = await sheets.batchGet([JARS_RANGE]);
    expect(tabRange?.values[0]).toEqual([...JARS_TAB.header]);
    expect(tabRange?.values[1]).toEqual(s11Row);

    const decoded = decodeJarRow(tabRange?.values[1] ?? []);
    expect(decoded.kind).toBe("ok");
    if (decoded.kind === "ok") {
      expect(decoded.record.status).toBe("active");
      expect(decoded.record.feedBps).toBe(4300);
      expect(decoded.record.feedMonthly).toBeNull();
      expect(decoded.record.renewMonths).toBeNull();
      expect(decoded.record.cycleStart).toBeNull();
      expect(decoded.record.sortOrder).toBe(1);
      expect(decoded.record.origin).toBe("web");
    }
  });

  it.each([
    [
      "different name",
      [
        "id",
        "title",
        "type",
        "icon",
        "color",
        "sort_order",
        "updated_at",
        "deleted_at",
        "origin",
      ],
    ],
    ["too short", ["id", "name"]],
    ["extra column", [...CATEGORIES_TAB.header, "extra"]],
  ])("HEADER_MISMATCH (%s) and writes nothing", async (_n, row) => {
    const { sheets, calls } = setup((c) => {
      if (c.url.includes("values:batchGet"))
        return headerRanges({ categories: row });
      if (c.method === "POST") return { status: 200, json: {} };
      return meta("categories");
    });
    const err = await sheets
      .ensureTabs([CATEGORIES_TAB, SYNC_LOG_TAB])
      .catch((e: unknown) => e);
    expect(err).toMatchObject({ kind: "HEADER_MISMATCH", retryable: false });
    expect((err as Error).message).toContain("categories");
    expect(calls.every((c) => c.method === "GET")).toBe(true);
  });

  it("propagates HTTP errors from the metadata call", async () => {
    const { sheets } = setup(() => ({ status: 403 }));
    await expect(sheets.ensureTabs(SHEET_TAB_SPECS)).rejects.toMatchObject({
      kind: "AUTH",
    });
  });
});
