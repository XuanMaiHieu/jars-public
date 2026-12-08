/**
 * Codecs of the five jar tabs (ADR 20, J-02): display columns (written,
 * never read) + machine columns in `*_SYNC_COLUMNS` order. Round trip per
 * table, display lookups, JSON cells validated by the contract's zod,
 * deterministic ids, malformed rows.
 */
import {
  INCOME_RULE_SYNC_COLUMNS,
  JAR_CATEGORY_SYNC_COLUMNS,
  JAR_ENTRY_SYNC_COLUMNS,
  JAR_OVERRIDE_SYNC_COLUMNS,
  JAR_SYNC_COLUMNS,
} from "@jars/db";
import { describe, expect, it } from "vitest";
import {
  jarAllocationEntryId,
  jarCategoryId,
  jarOverrideId,
} from "../domain/ids";
import { NOTE_MAX_LENGTH } from "../domain/schemas";
import {
  INCOME_RULES_TAB,
  JAR_CATEGORIES_TAB,
  JAR_ENTRIES_TAB,
  JAR_OVERRIDES_TAB,
  JARS_TAB,
} from "../sheets/specs";
import type { DecodeResult } from "./codec-cells";
import {
  decodeIncomeRuleRow,
  decodeJarCategoryRow,
  decodeJarEntryRow,
  decodeJarOverrideRow,
  decodeJarRow,
  encodeIncomeRuleRow,
  encodeJarCategoryRow,
  encodeJarEntryRow,
  encodeJarOverrideRow,
  encodeJarRow,
  type IncomeRuleRecord,
  incomeRuleContentEqual,
  type JarCategoryRecord,
  type JarEntryRecord,
  type JarOverrideRecord,
  type JarRecord,
  jarCategoryContentEqual,
  jarContentEqual,
  jarEntryContentEqual,
  jarOverrideContentEqual,
} from "./jar-codecs";
import { buildDisplayLookup, decodeLwwTab } from "./lww-tables";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const J_ESS = id(1); // Thiết yếu
const J_FUN = id(2); // Hưởng thụ
const J_GROW = id(3); // Tăng trưởng
const J_GOAL = id(4); // Đồng hồ
const C_FOOD = id(11);
const C_SALARY = id(12);
const C_BONUS = id(13);
const TX = id(21);
const INCOME = id(22);
const U = "2026-11-30T05:00:00.123Z";
const BIG = 9_007_199_254_740_991; // Number.MAX_SAFE_INTEGER

const SPEND: JarRecord = {
  id: J_ESS,
  name: "Thiết yếu",
  icon: "home",
  color: "#FF9447",
  kind: "spend",
  parentId: null,
  startDate: "2026-12-01",
  target: null,
  deadline: null,
  feedBps: null,
  feedMonthly: null,
  renewMonths: null,
  cycleStart: null,
  monthlyLimit: null,
  status: "active",
  sortOrder: 1,
  updatedAt: U,
  deletedAt: null,
  origin: "web",
};
const GOAL: JarRecord = {
  ...SPEND,
  id: J_GOAL,
  name: "Đồng hồ mới",
  icon: null,
  color: null,
  kind: "goal",
  parentId: J_FUN,
  target: 8_000_000,
  deadline: "2027-06-01",
  feedBps: 2500,
  feedMonthly: null,
  renewMonths: null,
  cycleStart: null,
  sortOrder: 7,
};
const JAR_CAT: JarCategoryRecord = {
  id: jarCategoryId(C_FOOD),
  categoryId: C_FOOD,
  jarId: J_ESS,
  updatedAt: U,
  deletedAt: null,
  origin: "android",
};
const ENTRY: JarEntryRecord = {
  id: jarAllocationEntryId(INCOME, J_GROW),
  jarId: J_GROW,
  kind: "allocate",
  amount: 4_683_000,
  occurredAt: "2026-12-05T09:30:00+07:00",
  sourceTxId: INCOME,
  transferGroup: null,
  note: null,
  updatedAt: U,
  deletedAt: null,
  origin: "web",
};
const TRANSFER_OUT: JarEntryRecord = {
  ...ENTRY,
  id: id(31),
  jarId: J_FUN,
  kind: "transfer",
  amount: -1_000_000,
  sourceTxId: null,
  transferGroup: id(32),
  note: "góp mục tiêu — đồng hồ",
};
const RULE: IncomeRuleRecord = {
  id: id(41),
  name: "Lương IT",
  categoryIds: [C_SALARY, C_BONUS].sort(),
  lines: [
    { jarId: J_ESS, kind: "fixed", value: 4_500_000 },
    { jarId: J_FUN, kind: "percent", value: 1000 },
    { jarId: J_GROW, kind: "remainder" },
  ],
  autoApply: false,
  sortOrder: 0,
  updatedAt: U,
  deletedAt: null,
  origin: "web",
};
const OVERRIDE: JarOverrideRecord = {
  id: jarOverrideId(TX),
  transactionId: TX,
  jarId: J_GOAL,
  updatedAt: U,
  deletedAt: null,
  origin: "web",
};

const lookup = buildDisplayLookup({
  categories: [
    { id: C_FOOD, name: "Ăn uống" },
    { id: C_SALARY, name: "Lương" },
    { id: C_BONUS, name: "Thưởng" },
  ],
  jars: [
    SPEND,
    { id: J_FUN, name: "Hưởng thụ" },
    { id: J_GROW, name: "Tăng trưởng" },
    GOAL,
  ],
});

/** Display columns of each tab (filled with junk: never read). */
const DISPLAY_WIDTH = new Map<readonly string[], number>([
  [JAR_SYNC_COLUMNS, 3],
  [JAR_CATEGORY_SYNC_COLUMNS, 2],
  [JAR_ENTRY_SYNC_COLUMNS, 3],
  [INCOME_RULE_SYNC_COLUMNS, 2],
  [JAR_OVERRIDE_SYNC_COLUMNS, 1],
]);

/** Display cells (junk) + machine columns from a column → value map. */
function rowOf(
  columns: readonly string[],
  base: Record<string, unknown>,
  over: Record<string, unknown> = {},
): unknown[] {
  const v = { ...base, ...over };
  const width = DISPLAY_WIDTH.get(columns) ?? 0;
  const display = Array.from({ length: width }, (_, i) => `gõ tay ${i}`);
  return [...display, ...columns.map((c) => v[c])];
}

const jarCells: Record<string, unknown> = {
  id: J_GOAL,
  name: "Đồng hồ mới",
  icon: "",
  color: "",
  kind: "goal",
  parent_id: J_FUN,
  start_date: "2026-12-01",
  target: 8_000_000,
  deadline: "2027-06-01",
  feed_bps: 2500,
  feed_monthly: "",
  renew_months: "",
  cycle_start: "",
  monthly_limit: "",
  status: "active",
  sort_order: 7,
  updated_at: U,
  deleted_at: "",
  origin: "web",
};
const catCells: Record<string, unknown> = {
  id: jarCategoryId(C_FOOD),
  category_id: C_FOOD,
  jar_id: J_ESS,
  updated_at: U,
  deleted_at: "",
  origin: "android",
};
const entryCells: Record<string, unknown> = {
  id: ENTRY.id,
  jar_id: J_GROW,
  kind: "allocate",
  amount: 4_683_000,
  occurred_at: "2026-12-05T09:30:00+07:00",
  source_tx_id: INCOME,
  transfer_group: "",
  note: "",
  updated_at: U,
  deleted_at: "",
  origin: "web",
};
const LINES_JSON = `[{"jar_id":"${J_ESS}","kind":"fixed","value":4500000},{"jar_id":"${J_FUN}","kind":"percent","value":1000},{"jar_id":"${J_GROW}","kind":"remainder"}]`;
const ruleCells: Record<string, unknown> = {
  id: id(41),
  name: "Lương IT",
  category_ids: JSON.stringify(RULE.categoryIds),
  lines: LINES_JSON,
  auto_apply: 0,
  sort_order: 0,
  updated_at: U,
  deleted_at: "",
  origin: "web",
};
const ovrCells: Record<string, unknown> = {
  id: jarOverrideId(TX),
  transaction_id: TX,
  jar_id: J_GOAL,
  updated_at: U,
  deleted_at: "",
  origin: "web",
};

function malformed(d: DecodeResult<unknown>) {
  if (d.kind !== "malformed") throw new Error(`expected malformed: ${d.kind}`);
  return d;
}

describe("encode: display columns then machine columns (header length)", () => {
  it("jars: name, kind label, parent jar name ('Hũ mẹ')", () => {
    const r = encodeJarRow(GOAL, lookup);
    expect(r).toHaveLength(JARS_TAB.header.length);
    expect(r.slice(0, 3)).toEqual(["Đồng hồ mới", "Mục tiêu", "Hưởng thụ"]);
    expect(r.slice(3)).toEqual(JAR_SYNC_COLUMNS.map((c) => jarCells[c]));
    expect(encodeJarRow(SPEND, lookup).slice(0, 3)).toEqual([
      "Thiết yếu",
      "Chi tiêu",
      "",
    ]);
    expect(encodeJarRow({ ...SPEND, kind: "saving" })[1]).toBe("Tích luỹ");
    // parent unknown (deleted on another device, not pulled yet): empty
    expect(encodeJarRow(GOAL)[2]).toBe("");
  });

  it("jar_categories: category name, jar name", () => {
    const r = encodeJarCategoryRow(JAR_CAT, lookup);
    expect(r).toHaveLength(JAR_CATEGORIES_TAB.header.length);
    expect(r.slice(0, 2)).toEqual(["Ăn uống", "Thiết yếu"]);
    expect(r.slice(2)).toEqual(
      JAR_CATEGORY_SYNC_COLUMNS.map((c) => catCells[c]),
    );
    expect(encodeJarCategoryRow(JAR_CAT).slice(0, 2)).toEqual(["", ""]);
  });

  it("jar_entries: jar name, kind label, signed amount", () => {
    const r = encodeJarEntryRow(ENTRY, lookup);
    expect(r).toHaveLength(JAR_ENTRIES_TAB.header.length);
    expect(r.slice(0, 3)).toEqual(["Tăng trưởng", "Chia thu nhập", 4_683_000]);
    expect(r.slice(3)).toEqual(
      JAR_ENTRY_SYNC_COLUMNS.map((c) => entryCells[c]),
    );
    expect(encodeJarEntryRow(TRANSFER_OUT, lookup).slice(0, 3)).toEqual([
      "Hưởng thụ",
      "Chuyển",
      -1_000_000,
    ]);
    expect(encodeJarEntryRow({ ...ENTRY, kind: "seed" })[1]).toBe(
      "Nạp ban đầu",
    );
    expect(encodeJarEntryRow({ ...ENTRY, kind: "release" })[1]).toBe(
      "Trả về Chưa chia",
    );
  });

  it("income_rules: name, income category names ('Mặc định' when none); lines snake_case", () => {
    const r = encodeIncomeRuleRow(RULE, lookup);
    expect(r).toHaveLength(INCOME_RULES_TAB.header.length);
    const names = [
      [C_SALARY, "Lương"],
      [C_BONUS, "Thưởng"],
    ]
      .sort((a, b) => ((a[0] ?? "") < (b[0] ?? "") ? -1 : 1))
      .map((x) => x[1])
      .join(", ");
    expect(r.slice(0, 2)).toEqual(["Lương IT", names]);
    expect(r.slice(2)).toEqual(
      INCOME_RULE_SYNC_COLUMNS.map((c) => ruleCells[c]),
    );
    expect(encodeIncomeRuleRow({ ...RULE, categoryIds: [] }, lookup)[1]).toBe(
      "Mặc định",
    );
    expect(encodeIncomeRuleRow({ ...RULE, autoApply: true })[6]).toBe(1);
  });

  it("jar_overrides: jar name", () => {
    const r = encodeJarOverrideRow(OVERRIDE, lookup);
    expect(r).toHaveLength(JAR_OVERRIDES_TAB.header.length);
    expect(r[0]).toBe("Đồng hồ mới");
    expect(r.slice(1)).toEqual(
      JAR_OVERRIDE_SYNC_COLUMNS.map((c) => ovrCells[c]),
    );
  });
});

describe("round trip (encode → decode = same record)", () => {
  const jars: JarRecord[] = [
    SPEND,
    GOAL,
    { ...SPEND, id: J_GROW, kind: "saving", icon: null, sortOrder: 0 },
    { ...GOAL, parentId: null, status: "reached", target: BIG },
    { ...GOAL, status: "closed", feedBps: 0, deletedAt: U, origin: "import" },
  ];
  const cats: JarCategoryRecord[] = [
    JAR_CAT,
    { ...JAR_CAT, deletedAt: U, origin: "web" },
  ];
  const entries: JarEntryRecord[] = [
    ENTRY,
    TRANSFER_OUT,
    { ...TRANSFER_OUT, id: id(33), jarId: J_GOAL, amount: 1_000_000 },
    {
      ...ENTRY,
      id: id(34),
      kind: "seed",
      sourceTxId: null,
      amount: BIG,
      note: "khởi tạo",
    },
    {
      ...ENTRY,
      id: id(35),
      kind: "release",
      sourceTxId: null,
      amount: -BIG,
      deletedAt: U,
    },
  ];
  const rules: IncomeRuleRecord[] = [
    RULE,
    {
      ...RULE,
      id: id(42),
      name: "Mặc định",
      categoryIds: [],
      lines: [{ jarId: J_GROW, kind: "remainder" }],
      autoApply: true,
      sortOrder: 3,
      deletedAt: U,
    },
  ];
  const overrides: JarOverrideRecord[] = [
    OVERRIDE,
    { ...OVERRIDE, deletedAt: U, origin: "android" },
  ];

  it("jars", () => {
    for (const r of jars) {
      const d = decodeJarRow(encodeJarRow(r, lookup));
      expect(d).toEqual({ kind: "ok", record: r });
      if (d.kind === "ok") expect(jarContentEqual(d.record, r)).toBe(true);
    }
  });
  it("jar_categories", () => {
    for (const r of cats) {
      const d = decodeJarCategoryRow(encodeJarCategoryRow(r, lookup));
      expect(d).toEqual({ kind: "ok", record: r });
      if (d.kind === "ok")
        expect(jarCategoryContentEqual(d.record, r)).toBe(true);
    }
  });
  it("jar_entries (signed, incl. ±MAX_SAFE_INTEGER)", () => {
    for (const r of entries) {
      const d = decodeJarEntryRow(encodeJarEntryRow(r, lookup));
      expect(d).toEqual({ kind: "ok", record: r });
      if (d.kind === "ok") expect(jarEntryContentEqual(d.record, r)).toBe(true);
    }
  });
  it("income_rules (JSON cells)", () => {
    for (const r of rules) {
      const d = decodeIncomeRuleRow(encodeIncomeRuleRow(r, lookup));
      expect(d).toEqual({ kind: "ok", record: r });
      if (d.kind === "ok")
        expect(incomeRuleContentEqual(d.record, r)).toBe(true);
    }
  });
  it("jar_overrides", () => {
    for (const r of overrides) {
      const d = decodeJarOverrideRow(encodeJarOverrideRow(r, lookup));
      expect(d).toEqual({ kind: "ok", record: r });
      if (d.kind === "ok")
        expect(jarOverrideContentEqual(d.record, r)).toBe(true);
    }
  });

  it("display cells are ignored on read (hand edits there are not synced)", () => {
    const cells = encodeJarCategoryRow(JAR_CAT, lookup);
    cells[0] = "Danh mục sửa tay";
    cells[1] = "Hũ khác";
    expect(decodeJarCategoryRow(cells)).toEqual({
      kind: "ok",
      record: JAR_CAT,
    });
  });

  it("tolerates digit strings, unsorted / duplicate category ids, spaced JSON, empty optionals", () => {
    const d = decodeIncomeRuleRow(
      rowOf(INCOME_RULE_SYNC_COLUMNS, ruleCells, {
        category_ids: JSON.stringify([C_BONUS, C_SALARY, C_BONUS].reverse()),
        lines: JSON.stringify(JSON.parse(LINES_JSON), null, 2),
        auto_apply: "0",
        sort_order: "",
      }),
    );
    expect(d).toEqual({ kind: "ok", record: RULE });
    const j = decodeJarRow(
      rowOf(JAR_SYNC_COLUMNS, jarCells, {
        target: "8000000",
        feed_bps: "2500",
        sort_order: "7",
      }),
    );
    expect(j).toEqual({ kind: "ok", record: GOAL });
    const s = decodeJarRow(
      rowOf(
        JAR_SYNC_COLUMNS,
        { ...jarCells, id: J_ESS, kind: "spend", parent_id: undefined },
        { target: "  ", deadline: undefined, feed_bps: "" },
      ),
    );
    expect(s).toMatchObject({
      kind: "ok",
      record: { target: null, deadline: null, feedBps: null, parentId: null },
    });
  });

  it("jar_entries.occurred_at is normalised to +07:00", () => {
    const d = decodeJarEntryRow(
      rowOf(JAR_ENTRY_SYNC_COLUMNS, entryCells, {
        occurred_at: "2026-12-05T02:30:00.000Z",
      }),
    );
    expect(d).toMatchObject({
      kind: "ok",
      record: { occurredAt: "2026-12-05T09:30:00+07:00" },
    });
  });
});

describe("malformed rows (MALFORMED_REMOTE_ROW)", () => {
  it("blank row → blank; display-only row → malformed without id", () => {
    for (const decode of [
      decodeJarRow,
      decodeJarCategoryRow,
      decodeJarEntryRow,
      decodeIncomeRuleRow,
      decodeJarOverrideRow,
    ]) {
      expect(decode([])).toEqual({ kind: "blank" });
      expect(decode(["", " "])).toEqual({ kind: "blank" });
      const m = malformed(decode(["gõ tay"]));
      expect(m.id).toBeNull();
      expect(m.error).toContain("hand-entered");
    }
  });

  const jarBad: [string, Record<string, unknown>, string][] = [
    ["kind enum", { kind: "bucket" }, "kind"],
    ["status enum", { status: "done" }, "status"],
    ["origin enum", { origin: "ios" }, "origin"],
    ["name empty", { name: "" }, "name"],
    ["name too long", { name: "x".repeat(41) }, "name"],
    ["icon invalid", { icon: "Food!" }, "icon"],
    ["color invalid", { color: "red" }, "color"],
    ["parent_id not uuid", { parent_id: "Hưởng thụ" }, "parent_id"],
    ["start_date not a date", { start_date: "01/12/2026" }, "start_date"],
    ["deadline impossible", { deadline: "2027-02-30" }, "deadline"],
    ["target 0", { target: 0 }, "target"],
    ["target fraction", { target: 1000.5 }, "target"],
    ["target text", { target: "8tr" }, "target"],
    ["feed_bps > 10000", { feed_bps: 10_001 }, "feed_bps"],
    ["feed_bps negative", { feed_bps: -1 }, "feed_bps"],
    ["feed_bps fraction", { feed_bps: 12.5 }, "feed_bps"],
    ["sort_order negative", { sort_order: -1 }, "sort_order"],
    ["updated_at invalid", { updated_at: "hôm qua" }, "updated_at"],
    ["id not uuid", { id: "abc" }, "id"],
    ["goal without target", { target: "" }, "Hũ mục tiêu cần số tiền"],
    ["goal without deadline", { deadline: "" }, "Hũ mục tiêu cần hạn"],
    ["deadline before start", { deadline: "2026-11-01" }, "Hạn phải sau"],
    [
      "spend with goal fields",
      { kind: "spend", parent_id: "" },
      "Chỉ hũ mục tiêu",
    ],
  ];
  it.each(jarBad)("jars: %s", (_n, over, needle) => {
    const m = malformed(decodeJarRow(rowOf(JAR_SYNC_COLUMNS, jarCells, over)));
    expect(m.error).toContain(needle);
    if (over.id === undefined) expect(m.id).toBe(J_GOAL);
  });

  const catBad: [string, Record<string, unknown>, string][] = [
    ["category_id not uuid", { category_id: "Ăn uống" }, "category_id"],
    ["jar_id empty", { jar_id: "" }, "jar_id"],
    ["origin enum", { origin: "" }, "origin"],
    ["id is not jarCategoryId(category_id)", { id: id(99) }, "jarCategoryId"],
    [
      "category_id edited by hand (id no longer matches)",
      { category_id: C_SALARY },
      "jarCategoryId",
    ],
  ];
  it.each(catBad)("jar_categories: %s", (_n, over, needle) => {
    const m = malformed(
      decodeJarCategoryRow(rowOf(JAR_CATEGORY_SYNC_COLUMNS, catCells, over)),
    );
    expect(m.error).toContain(needle);
  });

  const entryBad: [string, Record<string, unknown>, string][] = [
    ["kind enum", { kind: "spend" }, "kind"],
    ["amount 0", { amount: 0 }, "amount"],
    ["amount fraction", { amount: 1000.5 }, "amount"],
    ["amount text", { amount: "5tr" }, "amount"],
    ["amount unsafe", { amount: 2 ** 53 + 2 }, "amount"],
    ["amount empty", { amount: "" }, "amount"],
    ["jar_id not uuid", { jar_id: "Tăng trưởng" }, "jar_id"],
    ["occurred_at invalid", { occurred_at: "05/12/2026" }, "occurred_at"],
    ["source_tx_id not uuid", { source_tx_id: "x" }, "source_tx_id"],
    ["allocate without source", { source_tx_id: "" }, "source_tx_id"],
    [
      "transfer without group",
      { kind: "transfer", source_tx_id: "" },
      "transfer_group",
    ],
    ["transfer_group not uuid", { transfer_group: "g1" }, "transfer_group"],
    ["note too long", { note: "x".repeat(NOTE_MAX_LENGTH + 1) }, "note"],
    ["allocate negative", { amount: -5 }, "must be > 0 for allocate"],
    [
      "seed negative",
      { kind: "seed", source_tx_id: "", amount: -5 },
      "must be > 0 for seed",
    ],
    [
      "release positive",
      { kind: "release", source_tx_id: "", amount: 5 },
      "must be < 0 for release",
    ],
    [
      "allocate id is not jarAllocationEntryId(source_tx_id, jar_id)",
      { jar_id: J_FUN },
      "jarAllocationEntryId",
    ],
    [
      "allocate source_tx_id edited by hand",
      { source_tx_id: TX },
      "jarAllocationEntryId",
    ],
  ];
  it("jar_entries: transfer accepts both signs; seed > 0 and release < 0 accepted", () => {
    for (const over of [
      {
        kind: "transfer",
        source_tx_id: "",
        transfer_group: id(32),
        amount: -7,
      },
      { kind: "transfer", source_tx_id: "", transfer_group: id(32), amount: 7 },
      { kind: "seed", source_tx_id: "", amount: 7 },
      { kind: "release", source_tx_id: "", amount: -7 },
    ]) {
      expect(
        decodeJarEntryRow(rowOf(JAR_ENTRY_SYNC_COLUMNS, entryCells, over)).kind,
      ).toBe("ok");
    }
  });
  it.each(entryBad)("jar_entries: %s", (_n, over, needle) => {
    const m = malformed(
      decodeJarEntryRow(rowOf(JAR_ENTRY_SYNC_COLUMNS, entryCells, over)),
    );
    expect(m.error).toContain(needle);
    expect(m.id).toBe(ENTRY.id);
  });

  const lines = (v: unknown) => JSON.stringify(v);
  const ruleBad: [string, Record<string, unknown>, string][] = [
    ["lines not JSON", { lines: "Thiết yếu 4tr5" }, "lines"],
    ["lines empty cell", { lines: "" }, "lines"],
    ["lines not an array", { lines: '{"jar_id":"x"}' }, "lines"],
    ["lines empty array", { lines: "[]" }, "lines"],
    [
      "lines camelCase keys (not the stored form)",
      { lines: lines([{ jarId: J_GROW, kind: "remainder" }]) },
      "lines",
    ],
    [
      "lines unknown kind",
      {
        lines: lines([
          { jar_id: J_ESS, kind: "half" },
          { jar_id: J_GROW, kind: "remainder" },
        ]),
      },
      "lines",
    ],
    [
      "lines two remainders",
      {
        lines: lines([
          { jar_id: J_ESS, kind: "remainder" },
          { jar_id: J_GROW, kind: "remainder" },
        ]),
      },
      "phần còn lại",
    ],
    [
      "lines no remainder",
      { lines: lines([{ jar_id: J_ESS, kind: "fixed", value: 1 }]) },
      "phần còn lại",
    ],
    [
      "lines Σ% > 100%",
      {
        lines: lines([
          { jar_id: J_ESS, kind: "percent", value: 6000 },
          { jar_id: J_FUN, kind: "percent", value: 5000 },
          { jar_id: J_GROW, kind: "remainder" },
        ]),
      },
      "100%",
    ],
    [
      "lines same jar twice",
      {
        lines: lines([
          { jar_id: J_GROW, kind: "fixed", value: 1 },
          { jar_id: J_GROW, kind: "remainder" },
        ]),
      },
      "Mỗi hũ",
    ],
    [
      "lines fixed amount not an integer",
      {
        lines: lines([
          { jar_id: J_ESS, kind: "fixed", value: 4.5 },
          { jar_id: J_GROW, kind: "remainder" },
        ]),
      },
      "lines",
    ],
    [
      "lines jar_id not uuid",
      { lines: lines([{ jar_id: "Tăng trưởng", kind: "remainder" }]) },
      "lines",
    ],
    [
      "category_ids not JSON",
      { category_ids: "Lương, Thưởng" },
      "category_ids",
    ],
    ["category_ids not uuids", { category_ids: '["x"]' }, "category_ids"],
    ["category_ids null", { category_ids: "null" }, "category_ids"],
    ["category_ids empty cell", { category_ids: "" }, "category_ids"],
    ["auto_apply 2", { auto_apply: 2 }, "auto_apply"],
    ["auto_apply TRUE", { auto_apply: true }, "auto_apply"],
    ["auto_apply empty", { auto_apply: "" }, "auto_apply"],
    ["name empty", { name: " " }, "name"],
    ["name too long", { name: "x".repeat(41) }, "name"],
    ["deleted_at invalid", { deleted_at: "x" }, "deleted_at"],
  ];
  it.each(ruleBad)("income_rules: %s", (_n, over, needle) => {
    const m = malformed(
      decodeIncomeRuleRow(rowOf(INCOME_RULE_SYNC_COLUMNS, ruleCells, over)),
    );
    expect(m.error).toContain(needle);
    expect(m.id).toBe(id(41));
  });

  const ovrBad: [string, Record<string, unknown>, string][] = [
    ["transaction_id not uuid", { transaction_id: "tx" }, "transaction_id"],
    ["jar_id not uuid", { jar_id: "Hũ" }, "jar_id"],
    [
      "id is not jarOverrideId(transaction_id)",
      { id: id(99) },
      "jarOverrideId",
    ],
    ["updated_at empty", { updated_at: "" }, "updated_at"],
  ];
  it.each(ovrBad)("jar_overrides: %s", (_n, over, needle) => {
    const m = malformed(
      decodeJarOverrideRow(rowOf(JAR_OVERRIDE_SYNC_COLUMNS, ovrCells, over)),
    );
    expect(m.error).toContain(needle);
  });

  it("decodeLwwTab: bad rows go to `malformed` with table + rowIndex, others still decode", () => {
    const good = encodeIncomeRuleRow(RULE);
    const bad = rowOf(INCOME_RULE_SYNC_COLUMNS, ruleCells, {
      id: id(43),
      lines: "[oops",
    });
    const d = decodeLwwTab("incomeRules", [bad, [], good]);
    expect(d.rows).toEqual([{ rowIndex: 4, record: RULE }]);
    expect(d.malformed).toEqual([
      {
        table: "income_rules",
        rowIndex: 2,
        id: id(43),
        error: expect.stringContaining("lines"),
      },
    ]);
  });
});
