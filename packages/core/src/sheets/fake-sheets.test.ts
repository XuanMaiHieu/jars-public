import { describe, expect, it } from "vitest";
import { isSheetsError, type SheetsErrorKind } from "./errors";
import { createFakeSheets } from "./fake-sheets";
import {
  CATEGORIES_TAB,
  CHECKPOINTS_TAB,
  SHEET_TAB_SPECS,
  SYNC_LOG_TAB,
  TRANSACTIONS_TAB,
} from "./specs";

async function kindOf(p: Promise<unknown>): Promise<SheetsErrorKind | "ok"> {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (isSheetsError(e)) return e.kind;
    throw e;
  }
}

async function ready() {
  const s = createFakeSheets();
  await s.ensureTabs(SHEET_TAB_SPECS);
  s.resetCalls();
  return s;
}

describe("fake ensureTabs (mirrors the real client)", () => {
  it("creates all tabs with headers on an empty spreadsheet", async () => {
    const s = createFakeSheets();
    const r = await s.ensureTabs(SHEET_TAB_SPECS);
    expect(r).toEqual({
      created: [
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
      ],
      initialized: [],
    });
    expect(s.rows("transactions")).toEqual([[...TRANSACTIONS_TAB.header]]);
    expect(s.rows("categories")).toEqual([[...CATEGORIES_TAB.header]]);
    expect(s.rows("sync_log")).toEqual([[...SYNC_LOG_TAB.header]]);
    expect(s.rows("balance_checkpoints")).toEqual([
      [...CHECKPOINTS_TAB.header],
    ]);
    // no header read when nothing exists: 1 meta read + 2 writes
    expect(s.calls[0]).toMatchObject({ reads: 1, writes: 2 });
  });

  it("is a no-op (2 reads, 0 writes) when headers match", async () => {
    const s = await ready();
    expect(await s.ensureTabs(SHEET_TAB_SPECS)).toEqual({
      created: [],
      initialized: [],
    });
    expect(s.requestCount()).toEqual({ reads: 2, writes: 0, total: 2 });
  });

  it("creates only the missing tabs", async () => {
    const s = createFakeSheets({
      tabs: { transactions: [[...TRANSACTIONS_TAB.header]] },
    });
    const r = await s.ensureTabs(SHEET_TAB_SPECS);
    expect(r.created).toEqual([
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
    expect(r.initialized).toEqual([]);
  });

  it("upgrades a v1 spreadsheet (3 tabs) by adding only the missing tabs", async () => {
    const s = createFakeSheets({
      tabs: {
        transactions: [[...TRANSACTIONS_TAB.header], ["keep"]],
        categories: [[...CATEGORIES_TAB.header]],
        sync_log: [[...SYNC_LOG_TAB.header]],
      },
    });
    const r = await s.ensureTabs(SHEET_TAB_SPECS);
    expect(r).toEqual({
      created: [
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
      ],
      initialized: [],
    });
    expect(s.rows("transactions")).toEqual([
      [...TRANSACTIONS_TAB.header],
      ["keep"],
    ]);
    expect(s.rows("balance_checkpoints")).toEqual([
      [...CHECKPOINTS_TAB.header],
    ]);
  });

  it("writes the header when a tab exists with an empty row 1", async () => {
    const s = createFakeSheets({ tabs: { categories: [[]] } });
    const r = await s.ensureTabs([CATEGORIES_TAB]);
    expect(r).toEqual({ created: [], initialized: ["categories"] });
    expect(s.rows("categories")).toEqual([[...CATEGORIES_TAB.header]]);
  });

  it("throws HEADER_MISMATCH and modifies nothing", async () => {
    const s = createFakeSheets({ tabs: { categories: [["id", "oops"]] } });
    expect(await kindOf(s.ensureTabs(SHEET_TAB_SPECS))).toBe("HEADER_MISMATCH");
    expect(s.tabTitles()).toEqual(["categories"]);
    expect(s.rows("categories")).toEqual([["id", "oops"]]);
    expect(s.requestCount().writes).toBe(0);
  });

  it("a header with an extra column is a mismatch (length must match)", async () => {
    const s = createFakeSheets({
      tabs: { categories: [[...CATEGORIES_TAB.header, "extra"]] },
    });
    expect(await kindOf(s.ensureTabs([CATEGORIES_TAB]))).toBe(
      "HEADER_MISMATCH",
    );
  });
});

describe("fake batchGet", () => {
  it("returns ragged rows, numbers as numbers, omits trailing empty rows", async () => {
    const s = createFakeSheets({
      tabs: {
        t: [
          ["h1", "h2", "h3"],
          ["a", 1, true],
          ["b", "", "x"],
          ["c"],
          [],
          ["", "", ""],
        ],
      },
    });
    const [r] = await s.batchGet(["t!A:C"]);
    expect(r?.values).toEqual([
      ["h1", "h2", "h3"],
      ["a", 1, true],
      ["b", "", "x"],
      ["c"],
    ]);
    expect(typeof r?.values[1]?.[1]).toBe("number");
  });

  it("keeps interior blank rows as [] and numeric-looking strings as strings", async () => {
    const s = createFakeSheets({ tabs: { t: [["h"], [], ["12"], [12]] } });
    const [r] = await s.batchGet(["t!A:A"]);
    expect(r?.values).toEqual([["h"], [], ["12"], [12]]);
  });

  it("reads several ranges in one request, in order, with quoted tabs", async () => {
    const s = await ready();
    const [a, b] = await s.batchGet(["'categories'!1:1", "transactions!A:L"]);
    expect(a?.values).toEqual([[...CATEGORIES_TAB.header]]);
    expect(b?.values).toEqual([[...TRANSACTIONS_TAB.header]]);
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0]).toMatchObject({ op: "batchGet", reads: 1, writes: 0 });
  });

  it("clips to the requested columns; an empty tab gives values []", async () => {
    const s = createFakeSheets({ tabs: { t: [["a", "b", "c"]], e: [] } });
    expect((await s.batchGet(["t!B:C"]))[0]?.values).toEqual([["b", "c"]]);
    expect((await s.batchGet(["e!A:L"]))[0]?.values).toEqual([]);
  });

  it("echoes the range like Google", async () => {
    const s = createFakeSheets({ tabs: { t: [["a"], ["b"], ["c"]] } });
    expect((await s.batchGet(["t!A:L"]))[0]?.range).toBe("t!A1:L3");
  });

  it("returns copies (mutating the result does not touch the sheet)", async () => {
    const s = createFakeSheets({ tabs: { t: [["a"]] } });
    const [r] = await s.batchGet(["t!A:A"]);
    r?.values[0]?.push("zzz");
    expect(s.rows("t")).toEqual([["a"]]);
  });

  it("no request for an empty list; unknown tab is a 400 BAD_RESPONSE", async () => {
    const s = createFakeSheets();
    expect(await s.batchGet([])).toEqual([]);
    expect(s.calls).toHaveLength(0);
    expect(await kindOf(s.batchGet(["nope!A:L"]))).toBe("BAD_RESPONSE");
    expect(s.calls[0]?.failed).toBe("BAD_RESPONSE");
  });
});

describe("fake batchUpdate", () => {
  it("writes whole-row and single-row ranges, keeps types, leaves other cells", async () => {
    const s = createFakeSheets({
      tabs: { t: [["h"], ["x", "y", "z"], ["p", "q"]] },
    });
    await s.batchUpdate([
      { range: "t!A2:C2", values: [["a", 1]] },
      { range: "t!A3", values: [["only"]] },
      { range: "t!E5:F5", values: [["e", 2]] },
    ]);
    expect(s.rows("t")).toEqual([
      ["h"],
      ["a", 1, "z"],
      ["only", "q"],
      [],
      ["", "", "", "", "e", 2],
    ]);
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0]).toMatchObject({ op: "batchUpdate", writes: 1 });
  });

  it("an empty string clears a cell (reads back ragged)", async () => {
    const s = createFakeSheets({ tabs: { t: [["h"], ["a", "b"]] } });
    await s.batchUpdate([{ range: "t!A2:B2", values: [["a", ""]] }]);
    expect((await s.batchGet(["t!A:B"]))[0]?.values).toEqual([["h"], ["a"]]);
  });

  it("rejects values larger than the range (400) and writes nothing", async () => {
    const s = createFakeSheets({ tabs: { t: [["h"]] } });
    expect(
      await kindOf(
        s.batchUpdate([
          { range: "t!A2:A2", values: [["ok"]] },
          { range: "t!A3:B3", values: [["a", "b", "c"]] },
        ]),
      ),
    ).toBe("BAD_RESPONSE");
    expect(s.rows("t")).toEqual([["h"]]);
  });

  it("no request for an empty list", async () => {
    const s = createFakeSheets();
    await s.batchUpdate([]);
    expect(s.calls).toHaveLength(0);
  });

  it("writing to an unknown tab is BAD_RESPONSE", async () => {
    const s = createFakeSheets();
    expect(
      await kindOf(s.batchUpdate([{ range: "x!A1", values: [["a"]] }])),
    ).toBe("BAD_RESPONSE");
  });
});

describe("fake append", () => {
  it("appends after the last non-empty row and records the rows used", async () => {
    const s = await ready();
    await s.append("transactions!A:L", [["a"], ["b"]]);
    await s.append("transactions!A:L", [["c"]]);
    expect(s.rows("transactions").slice(1)).toEqual([["a"], ["b"], ["c"]]);
    expect(s.calls.map((c) => c.appendedRows)).toEqual([[2, 3], [4]]);
    expect(s.calls[0]).toMatchObject({ op: "append", writes: 1, reads: 0 });
  });

  it("skips trailing blank rows (after a hand-deleted tail)", async () => {
    const s = createFakeSheets({ tabs: { t: [["h"], ["a"], [], []] } });
    await s.append("t!A:L", [["n"]]);
    expect(s.rows("t")).toEqual([["h"], ["a"], ["n"]]);
  });

  it("no request for no rows", async () => {
    const s = await ready();
    await s.append("transactions!A:L", []);
    expect(s.calls).toHaveLength(0);
  });
});

describe("fault injection", () => {
  it.each([
    ["NETWORK", true],
    ["RATE_LIMIT", true],
    ["SERVER", true],
    ["AUTH", false],
  ] as const)(
    "failNext %s on each op, once, nothing applied",
    async (kind, retryable) => {
      const s = await ready();
      for (const op of [
        "batchGet",
        "batchUpdate",
        "append",
        "ensureTabs",
      ] as const) {
        s.failNext({ op, kind });
      }
      const before = JSON.stringify(s.rows("transactions"));
      const errs = await Promise.all([
        s.batchGet(["transactions!A:L"]).catch((e: unknown) => e),
        s
          .batchUpdate([{ range: "transactions!A2", values: [["x"]] }])
          .catch((e: unknown) => e),
        s.append("transactions!A:L", [["x"]]).catch((e: unknown) => e),
        s.ensureTabs(SHEET_TAB_SPECS).catch((e: unknown) => e),
      ]);
      for (const e of errs) {
        expect(
          isSheetsError(e) && e.kind === kind && e.retryable === retryable,
        ).toBe(true);
      }
      expect(JSON.stringify(s.rows("transactions"))).toBe(before);
      expect(s.calls.every((c) => c.failed === kind)).toBe(true);
      // consumed: the next call works
      expect((await s.batchGet(["transactions!A:L"]))[0]?.values).toHaveLength(
        1,
      );
    },
  );

  it("carries the HTTP status like the real client", async () => {
    const s = await ready();
    s.failNext({ op: "batchGet", kind: "RATE_LIMIT" });
    s.failNext({ op: "batchGet", kind: "SERVER" });
    const e1 = await s.batchGet(["transactions!A:L"]).catch((e: unknown) => e);
    const e2 = await s.batchGet(["transactions!A:L"]).catch((e: unknown) => e);
    expect(isSheetsError(e1) && e1.status).toBe(429);
    expect(isSheetsError(e2) && e2.status).toBe(503);
  });

  it("an op's fault does not fire for other ops", async () => {
    const s = await ready();
    s.failNext({ op: "append", kind: "NETWORK" });
    await expect(s.batchGet(["transactions!A:L"])).resolves.toBeDefined();
    expect(await kindOf(s.append("transactions!A:L", [["x"]]))).toBe("NETWORK");
  });

  it("applyBeforeFail simulates a lost response (written, but error)", async () => {
    const s = await ready();
    s.failNext({ op: "append", kind: "NETWORK", applyBeforeFail: true });
    expect(await kindOf(s.append("transactions!A:L", [["lost"]]))).toBe(
      "NETWORK",
    );
    expect(s.rows("transactions")[1]).toEqual(["lost"]);
    expect(s.calls[0]?.appendedRows).toEqual([2]);
  });

  it("failAfterPartialWrite applies the first n updates then throws", async () => {
    const s = createFakeSheets({ tabs: { t: [["h"], ["1"], ["2"], ["3"]] } });
    s.failAfterPartialWrite({ applyUpdates: 2 });
    const kind = await kindOf(
      s.batchUpdate([
        { range: "t!A2", values: [["A"]] },
        { range: "t!A3", values: [["B"]] },
        { range: "t!A4", values: [["C"]] },
      ]),
    );
    expect(kind).toBe("NETWORK");
    expect(s.rows("t")).toEqual([["h"], ["A"], ["B"], ["3"]]);
    // one-shot
    await s.batchUpdate([{ range: "t!A4", values: [["C"]] }]);
    expect(s.rows("t")[3]).toEqual(["C"]);
  });

  it("clearFaults drops queued faults", async () => {
    const s = await ready();
    s.failNext({ op: "batchGet", kind: "AUTH" });
    s.failAfterPartialWrite({ applyUpdates: 0 });
    s.clearFaults();
    await expect(s.batchGet(["transactions!A:L"])).resolves.toBeDefined();
    await expect(
      s.batchUpdate([{ range: "transactions!A2", values: [["x"]] }]),
    ).resolves.toBeUndefined();
  });
});

describe("manual edit helpers", () => {
  it("editCell sets and clears cells without counting as API calls", async () => {
    const s = await ready();
    s.editCell("transactions", "A2", "hand");
    s.editCell("transactions", "D2", 5);
    expect(s.rows("transactions")[1]).toEqual(["hand", "", "", 5]);
    s.editCell("transactions", "A2", null);
    s.editCell("transactions", "D2", null);
    expect(s.rows("transactions")).toEqual([[...TRANSACTIONS_TAB.header]]);
    expect(s.calls).toHaveLength(0);
  });

  it("deleteRow shifts rows up", () => {
    const s = createFakeSheets({ tabs: { t: [["h"], ["a"], ["b"], ["c"]] } });
    s.deleteRow("t", 3);
    expect(s.rows("t")).toEqual([["h"], ["a"], ["c"]]);
  });

  it("sortRows keeps the header, sorts by column (stable), blanks last", () => {
    const s = createFakeSheets({
      tabs: { t: [["h", "n"], ["b", 2], [], ["a", 10], ["b", 1]] },
    });
    s.sortRows("t", 1);
    expect(s.rows("t")).toEqual([
      ["h", "n"],
      ["a", 10],
      ["b", 2],
      ["b", 1],
    ]);
    s.sortRows("t", 2, { descending: true });
    expect(s.rows("t").map((r) => r[1])).toEqual(["n", 10, 2, 1]);
    s.sortRows("t", (x, y) => Number(x[1]) - Number(y[1]));
    expect(s.rows("t").map((r) => r[1])).toEqual(["n", 1, 2, 10]);
  });
});

describe("call log", () => {
  it("counts reads/writes per call and resets", async () => {
    const s = await ready();
    await s.batchGet(["transactions!A:L", "categories!A:I"]);
    await s.batchUpdate([{ range: "transactions!A2", values: [["x"]] }]);
    await s.append("categories!A:I", [["y"]]);
    expect(s.calls.map((c) => [c.op, c.ranges.length])).toEqual([
      ["batchGet", 2],
      ["batchUpdate", 1],
      ["append", 1],
    ]);
    expect(s.requestCount()).toEqual({ reads: 1, writes: 2, total: 3 });
    s.resetCalls();
    expect(s.requestCount().total).toBe(0);
  });
});

describe("append: Google table detection (modelled)", () => {
  const grid = () =>
    createFakeSheets({
      tabs: { t: [["h1", "h2"], ["a", 1], [], ["c", 3], ["d", 4]] },
    });

  it("from the range's first row, rows are INSERTED after the first contiguous block (into a gap, shifting rows below)", async () => {
    const s = grid();
    await s.append("t!A:B", [["new", 9]]);
    expect(s.rows("t")).toEqual([
      ["h1", "h2"],
      ["a", 1],
      ["new", 9],
      [],
      ["c", 3],
      ["d", 4],
    ]);
    expect(s.calls.at(-1)?.appendedRows).toEqual([3]);
  });

  it("anchored at the last row: appended after that row's block, nothing shifts", async () => {
    const s = grid();
    await s.append("t!A5:B", [["new", 9]]);
    expect(s.rows("t")).toEqual([
      ["h1", "h2"],
      ["a", 1],
      [],
      ["c", 3],
      ["d", 4],
      ["new", 9],
    ]);
  });

  it("empty anchor row: the table starts at the next non-empty row below; none → written at the anchor", async () => {
    const s = grid();
    await s.append("t!A3:B", [["x", 0]]);
    expect(s.rows("t")[5]).toEqual(["x", 0]); // after rows 4–5
    const e = createFakeSheets({ tabs: { t: [["h1", "h2"], ["a", 1], []] } });
    await e.append("t!A3:B", [["y", 0]]);
    expect(e.rows("t")).toEqual([
      ["h1", "h2"],
      ["a", 1],
      ["y", 0],
    ]);
  });
});
