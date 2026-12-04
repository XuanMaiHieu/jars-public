import type { IncomeRule, IncomeRuleLine } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  moveRuleLine,
  previewIncomeRuleDraft,
  removeRuleLine,
  setRuleLineKind,
  validateIncomeRuleDraft,
} from "./income-rules-logic";

const OPEN_JARS = new Set(["ty", "sk", "ht", "ql", "dp", "tt"]);

describe("income-rules-logic", () => {
  it("previews fixed -> BigInt percent -> remainder and detects shortfall", () => {
    const lines: IncomeRuleLine[] = [
      { jarId: "ty", kind: "fixed", value: 4_500_000 },
      { jarId: "sk", kind: "fixed", value: 1_300_000 },
      { jarId: "ht", kind: "percent", value: 2500 },
      { jarId: "tt", kind: "remainder" },
    ];
    const ok = previewIncomeRuleDraft(10_000_000, lines);
    expect(ok.totalLack).toBe(0);
    // R = 10_000_000 - 5_800_000 = 4_200_000; 25% = 1_050_000; remainder = 3_150_000
    expect(ok.rows.map((r) => r.amount)).toEqual([
      4_500_000, 1_300_000, 1_050_000, 3_150_000,
    ]);

    const short = previewIncomeRuleDraft(5_000_000, lines);
    expect(short.totalLack).toBe(800_000);
    expect(short.rows[1]).toEqual({ amount: 500_000, lack: 800_000 });
    expect(short.rows[3]).toEqual({ amount: 0, lack: 0 });
  });

  it("validates Σ% <= 100%, exactly 1 remainder, and deleted jars", () => {
    const base = {
      name: "Thưởng",
      categoryIds: ["c1"],
      lines: [
        { jarId: "ql", kind: "percent", value: 6000 },
        { jarId: "ht", kind: "percent", value: 5000 },
        { jarId: "tt", kind: "remainder" },
      ] as IncomeRuleLine[],
    };
    const overPct = validateIncomeRuleDraft(base, OPEN_JARS, []);
    expect(overPct.valid).toBe(false);
    expect(overPct.error).toContain("vượt 100%");

    const noRem = validateIncomeRuleDraft(
      { ...base, lines: [{ jarId: "ql", kind: "percent", value: 5000 }] },
      OPEN_JARS,
      [],
    );
    expect(noRem.valid).toBe(false);
    expect(noRem.remainderCount).toBe(0);

    const deleted = validateIncomeRuleDraft(
      {
        ...base,
        lines: [
          { jarId: "gone", kind: "fixed", value: 100_000 },
          { jarId: "tt", kind: "remainder" },
        ],
      },
      OPEN_JARS,
      [],
    );
    expect(deleted.valid).toBe(false);
    expect(deleted.deletedJarIds).toEqual(["gone"]);

    const other: IncomeRule = {
      id: "r2",
      name: "Khác",
      categoryIds: ["c1"],
      lines: [{ jarId: "tt", kind: "remainder" }],
      autoApply: false,
      sortOrder: 0,
      updatedAt: "2026-11-30T00:00:00Z",
      deletedAt: null,
      origin: "web",
    };
    const dupCat = validateIncomeRuleDraft(
      {
        name: "Thưởng",
        categoryIds: ["c1"],
        lines: [{ jarId: "tt", kind: "remainder" }],
      },
      OPEN_JARS,
      [other],
    );
    expect(dupCat.valid).toBe(false);
  });

  it("switches remainder cleanly and moves/removes lines", () => {
    const lines: IncomeRuleLine[] = [
      { jarId: "ty", kind: "fixed", value: 4_500_000 },
      { jarId: "tt", kind: "remainder" },
    ];
    const switched = setRuleLineKind(
      lines,
      0,
      "remainder",
      [4_500_000, 8_583_000],
    );
    expect(switched[0]).toEqual({ jarId: "ty", kind: "remainder" });
    expect(switched[1]).toEqual({
      jarId: "tt",
      kind: "fixed",
      value: 8_600_000,
    });

    const moved = moveRuleLine(switched, 0, 1);
    expect(moved.map((l) => l.jarId)).toEqual(["tt", "ty"]);
    expect(removeRuleLine(moved, 0)).toHaveLength(1);
    expect(
      removeRuleLine([{ jarId: "ty", kind: "remainder" }], 0),
    ).toHaveLength(1);
  });
});
