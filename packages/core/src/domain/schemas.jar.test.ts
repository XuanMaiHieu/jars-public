import { describe, expect, it } from "vitest";
import {
  allocationLinesSchema,
  type IncomeRuleLine,
  incomeRuleInputSchema,
  incomeRuleLineSchema,
  incomeRuleLinesJsonSchema,
  incomeRuleLinesSchema,
  jarAssignSchema,
  jarDeleteSchema,
  jarInputSchema,
  jarPatchSchema,
  jarShapeIssues,
  jarTransferSchema,
  previewAllocationQuerySchema,
  seedLinesSchema,
  serializeIncomeRuleLines,
} from "./schemas";

const J1 = "0b6c8a52-6f3e-4c1a-9a51-1f0d3d6c2a11";
const J2 = "5d1e2f43-1a2b-4c3d-8e4f-5a6b7c8d9e0f";
const J3 = "b53b6c49-fa15-4c4d-9fe1-894d9a1bffae";
const J4 = "1d4929ae-e1bb-4889-8c8e-054ffe62e457";

const messages = (r: {
  success: boolean;
  error?: { issues: { message: string }[] };
}) => r.error?.issues.map((i) => i.message) ?? [];

const spend = {
  name: "  Hưởng thụ ",
  kind: "spend",
  startDate: "2026-11-30",
} as const;
const goal = {
  name: "Đồng hồ mới",
  kind: "goal",
  parentId: J1,
  startDate: "2026-12-01",
  target: 8_000_000,
  deadline: "2027-06-01",
  feedBps: 3_000,
} as const;

describe("jarInputSchema", () => {
  it("normalises the name (trim + NFC) and nulls the goal fields of a spend jar", () => {
    expect(spend.name.normalize("NFD")).not.toBe(spend.name);
    const j = jarInputSchema.parse({
      ...spend,
      name: spend.name.normalize("NFD"),
    });
    expect(j.name).toBe("Hưởng thụ");
    expect(j.name).toBe(j.name.normalize("NFC"));
    expect(j).toMatchObject({
      icon: null,
      color: null,
      parentId: null,
      target: null,
      deadline: null,
      feedBps: null,
    });
  });

  it("rejects an empty or > 40 char name and a bad start date", () => {
    expect(jarInputSchema.safeParse({ ...spend, name: "   " }).success).toBe(
      false,
    );
    expect(
      jarInputSchema.safeParse({ ...spend, name: "x".repeat(41) }).success,
    ).toBe(false);
    expect(
      jarInputSchema.safeParse({ ...spend, name: "x".repeat(40) }).success,
    ).toBe(true);
    expect(
      jarInputSchema.safeParse({ ...spend, startDate: "2026-02-30" }).success,
    ).toBe(false);
    expect(jarInputSchema.safeParse({ ...spend, kind: "budget" }).success).toBe(
      false,
    );
  });

  it("accepts a full goal", () => {
    expect(jarInputSchema.parse(goal)).toMatchObject({
      kind: "goal",
      parentId: J1,
      target: 8_000_000,
      feedBps: 3_000,
    });
  });

  it("a goal needs parent, target, deadline and feed_bps", () => {
    for (const missing of ["parentId", "target", "deadline", "feedBps"]) {
      const { [missing as keyof typeof goal]: _, ...rest } = goal;
      expect(jarInputSchema.safeParse(rest).success, missing).toBe(false);
    }
  });

  it("a goal's target is integer VND > 0, feed_bps 0..10000, deadline after start", () => {
    for (const target of [0, -1, 1.5])
      expect(jarInputSchema.safeParse({ ...goal, target }).success).toBe(false);
    for (const feedBps of [0, 10_000])
      expect(jarInputSchema.safeParse({ ...goal, feedBps }).success).toBe(true);
    for (const feedBps of [-1, 10_001, 12.5])
      expect(jarInputSchema.safeParse({ ...goal, feedBps }).success).toBe(
        false,
      );
    expect(
      messages(jarInputSchema.safeParse({ ...goal, deadline: "2026-11-30" })),
    ).toContain("Hạn phải sau ngày bắt đầu");
  });

  it("a spend / saving jar carries no goal field and no parent", () => {
    for (const kind of ["spend", "saving"] as const) {
      expect(
        jarInputSchema.safeParse({ ...spend, kind, parentId: J1 }).success,
      ).toBe(false);
      expect(
        jarInputSchema.safeParse({ ...spend, kind, target: 1_000 }).success,
      ).toBe(false);
      expect(
        jarInputSchema.safeParse({ ...spend, kind, feedBps: 0 }).success,
      ).toBe(false);
      expect(
        jarInputSchema.safeParse({ ...spend, kind, deadline: "2027-01-01" })
          .success,
      ).toBe(false);
    }
  });
});

describe("jarShapeIssues (merged row of updateJar)", () => {
  it("allows a goal whose parent was deleted (§8 #11)", () => {
    expect(jarShapeIssues({ ...goal, parentId: null })).toEqual([]);
  });
  it("flags a goal patched to lose its target", () => {
    expect(jarShapeIssues({ ...goal, target: null })).toEqual([
      "Hũ mục tiêu cần số tiền mục tiêu",
    ]);
  });
  it("flags goal fields on a spend jar", () => {
    expect(jarShapeIssues({ kind: "spend", feedBps: 1_000 })).toEqual([
      "Chỉ hũ mục tiêu mới có mục tiêu, hạn và tỉ lệ nhận",
    ]);
  });
});

describe("jarPatchSchema / jarDeleteSchema / jarAssignSchema", () => {
  it("patch: everything optional, kind not patchable", () => {
    expect(jarPatchSchema.parse({})).toEqual({});
    expect(jarPatchSchema.parse({ kind: "goal", status: "closed" })).toEqual({
      status: "closed",
    });
    expect(jarPatchSchema.safeParse({ status: "paused" }).success).toBe(false);
    expect(jarPatchSchema.parse({ deadline: null })).toEqual({
      deadline: null,
    });
  });
  it("delete: balance to Chưa chia and no category move by default", () => {
    expect(jarDeleteSchema.parse({})).toEqual({
      balanceTo: null,
      categoriesTo: null,
    });
    expect(jarDeleteSchema.safeParse({ balanceTo: "x" }).success).toBe(false);
  });
  it("assign: a jar id or null", () => {
    expect(jarAssignSchema.parse({ jarId: null })).toEqual({ jarId: null });
    expect(jarAssignSchema.safeParse({}).success).toBe(false);
  });
});

// Lương IT (PRD §4.4)
const salary: IncomeRuleLine[] = [
  { jarId: J1, kind: "fixed", value: 4_500_000 },
  { jarId: J2, kind: "fixed", value: 1_300_000 },
  { jarId: J3, kind: "fixed", value: 1_400_000 },
  { jarId: J4, kind: "remainder" },
];

describe("incomeRuleLinesSchema", () => {
  it("accepts the salary and bonus rules and a single-remainder rule", () => {
    expect(incomeRuleLinesSchema.parse(salary)).toEqual(salary);
    expect(
      incomeRuleLinesSchema.safeParse([
        { jarId: J1, kind: "percent", value: 3_000 },
        { jarId: J2, kind: "percent", value: 1_000 },
        { jarId: J3, kind: "remainder" },
      ]).success,
    ).toBe(true);
    expect(
      incomeRuleLinesSchema.safeParse([{ jarId: J1, kind: "remainder" }])
        .success,
    ).toBe(true);
  });

  it("needs exactly one remainder", () => {
    const none = salary.slice(0, 3);
    expect(messages(incomeRuleLinesSchema.safeParse(none))).toContain(
      "Cần đúng một dòng “phần còn lại”",
    );
    const two = [
      ...salary.slice(0, 3),
      { jarId: J4, kind: "remainder" },
      { jarId: J1, kind: "remainder" },
    ];
    expect(incomeRuleLinesSchema.safeParse(two).success).toBe(false);
    expect(incomeRuleLinesSchema.safeParse([]).success).toBe(false);
  });

  it("caps Σ percent at 100% (10000 bp)", () => {
    const rule = (a: number, b: number) => [
      { jarId: J1, kind: "percent", value: a },
      { jarId: J2, kind: "percent", value: b },
      { jarId: J3, kind: "remainder" },
    ];
    expect(incomeRuleLinesSchema.safeParse(rule(6_000, 4_000)).success).toBe(
      true,
    );
    expect(
      messages(incomeRuleLinesSchema.safeParse(rule(6_000, 4_001))),
    ).toContain("Tổng % không được quá 100%");
  });

  it("one line per jar", () => {
    expect(
      messages(
        incomeRuleLinesSchema.safeParse([
          { jarId: J1, kind: "fixed", value: 1_000 },
          { jarId: J1, kind: "remainder" },
        ]),
      ),
    ).toContain("Mỗi hũ chỉ một dòng");
  });

  it("line values: fixed integer VND ≥ 0, percent 0..10000 bp", () => {
    const ok = (l: unknown) => incomeRuleLineSchema.safeParse(l).success;
    expect(ok({ jarId: J1, kind: "fixed", value: 0 })).toBe(true);
    expect(ok({ jarId: J1, kind: "fixed", value: -1 })).toBe(false);
    expect(ok({ jarId: J1, kind: "fixed", value: 1.5 })).toBe(false);
    expect(ok({ jarId: J1, kind: "fixed" })).toBe(false);
    expect(ok({ jarId: J1, kind: "percent", value: 10_001 })).toBe(false);
    expect(ok({ jarId: J1, kind: "percent", value: 33.3 })).toBe(false);
    expect(ok({ jarId: J1, kind: "share", value: 1 })).toBe(false);
    expect(ok({ jarId: "x", kind: "remainder" })).toBe(false);
  });
});

describe("stored lines JSON", () => {
  it("serialises with snake_case keys, no value on the remainder", () => {
    expect(JSON.parse(serializeIncomeRuleLines(salary))).toEqual([
      { jar_id: J1, kind: "fixed", value: 4_500_000 },
      { jar_id: J2, kind: "fixed", value: 1_300_000 },
      { jar_id: J3, kind: "fixed", value: 1_400_000 },
      { jar_id: J4, kind: "remainder" },
    ]);
  });

  it("round-trips through incomeRuleLinesJsonSchema", () => {
    expect(
      incomeRuleLinesJsonSchema.parse(serializeIncomeRuleLines(salary)),
    ).toEqual(salary);
  });

  it("rejects bad JSON, non-arrays, camelCase keys and invalid rules (→ MALFORMED)", () => {
    for (const cell of [
      "",
      "{",
      "{}",
      '"x"',
      JSON.stringify([{ jarId: J1, kind: "remainder" }]),
      JSON.stringify([{ jar_id: J1, kind: "fixed", value: 1 }]),
      JSON.stringify([
        { jar_id: J1, kind: "remainder" },
        { jar_id: J2, kind: "remainder" },
      ]),
    ])
      expect(incomeRuleLinesJsonSchema.safeParse(cell).success, cell).toBe(
        false,
      );
    expect(incomeRuleLinesJsonSchema.safeParse(42).success).toBe(false);
  });
});

describe("incomeRuleInputSchema", () => {
  it("dedupes + sorts category ids, empty = default rule, auto_apply off", () => {
    const r = incomeRuleInputSchema.parse({
      name: " Lương IT ",
      categoryIds: [J2, J1, J2],
      lines: salary,
    });
    expect(r.name).toBe("Lương IT");
    expect(r.categoryIds).toEqual([J1, J2]);
    expect(r.autoApply).toBe(false);
    expect(
      incomeRuleInputSchema.parse({ name: "Mặc định", lines: salary })
        .categoryIds,
    ).toEqual([]);
  });
  it("rejects invalid lines", () => {
    expect(
      incomeRuleInputSchema.safeParse({ name: "X", lines: salary.slice(0, 3) })
        .success,
    ).toBe(false);
  });
});

describe("allocation / seed / transfer inputs", () => {
  it("allocation lines: integer VND ≥ 0, one per jar", () => {
    expect(
      allocationLinesSchema.safeParse([
        { jarId: J1, amount: 4_500_000 },
        { jarId: J2, amount: 0 },
      ]).success,
    ).toBe(true);
    expect(
      allocationLinesSchema.safeParse([{ jarId: J1, amount: -1 }]).success,
    ).toBe(false);
    expect(
      allocationLinesSchema.safeParse([{ jarId: J1, amount: 0.5 }]).success,
    ).toBe(false);
    expect(
      allocationLinesSchema.safeParse([
        { jarId: J1, amount: 1 },
        { jarId: J1, amount: 2 },
      ]).success,
    ).toBe(false);
    expect(allocationLinesSchema.safeParse([]).success).toBe(false);
  });

  it("seed lines: amount > 0", () => {
    expect(
      seedLinesSchema.safeParse([
        { jarId: J1, amount: 40_000_000 },
        { jarId: J2, amount: 6_000_000 },
      ]).success,
    ).toBe(true);
    expect(seedLinesSchema.safeParse([{ jarId: J1, amount: 0 }]).success).toBe(
      false,
    );
  });

  it("preview: an income id, or amount + category", () => {
    expect(previewAllocationQuerySchema.safeParse({ txId: J1 }).success).toBe(
      true,
    );
    expect(
      previewAllocationQuerySchema.safeParse({
        amount: 13_083_000,
        categoryId: J2,
      }).success,
    ).toBe(true);
    expect(
      previewAllocationQuerySchema.safeParse({ amount: 13_083_000 }).success,
    ).toBe(false);
    expect(
      previewAllocationQuerySchema.safeParse({ amount: 0, categoryId: J2 })
        .success,
    ).toBe(false);
    expect(
      previewAllocationQuerySchema.safeParse({ txId: J1, amount: 100 }).success,
    ).toBe(false);
  });

  it("transfer: two different jars, amount > 0, note normalised", () => {
    expect(
      jarTransferSchema.parse({
        fromJarId: J1,
        toJarId: J2,
        amount: 200_000,
        note: "  ",
      }),
    ).toEqual({ fromJarId: J1, toJarId: J2, amount: 200_000, note: null });
    expect(
      messages(
        jarTransferSchema.safeParse({ fromJarId: J1, toJarId: J1, amount: 1 }),
      ),
    ).toContain("Chọn hai hũ khác nhau");
    expect(
      jarTransferSchema.safeParse({ fromJarId: J1, toJarId: J2, amount: 0 })
        .success,
    ).toBe(false);
  });
});
