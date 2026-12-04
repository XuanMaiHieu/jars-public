import type { Category } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  averageExpenseByCategory,
  buildDefaultIncomeRulesInput,
  buildDefaultJarInputs,
  buildInitialSeedAmounts,
  buildSeedLines,
  compactVnd,
  computeSeedSummary,
  describeDefaultIncomeRules,
  matchExpenseCategoriesToDefaultJars,
  openingBalanceForJarSetup,
  Q3_TOTAL,
  totalAverageByJar,
} from "./jar-setup-logic";

function tx(
  id: string,
  categoryId: string,
  amount: number,
  deletedAt: string | null = null,
  categoryType: "income" | "expense" = "expense",
  occurredAt = "2026-02-01T10:00:00+07:00",
) {
  return {
    id,
    categoryId,
    amount,
    deletedAt,
    occurredAt,
    updatedAt: "2026-02-01T10:00:00+07:00",
    note: null,
    origin: "web" as const,
    category: {
      name: "Danh mục",
      type: categoryType,
      icon: null,
      color: null,
    },
  };
}

function cat(
  id: string,
  name: string,
  type: "income" | "expense" = "expense",
): Category {
  return {
    id,
    name,
    type,
    icon: "star",
    color: "#F7B267",
    sortOrder: 0,
    updatedAt: "2026-11-30T00:00:00Z",
    deletedAt: null,
    origin: "web",
  };
}

describe("jar-setup-logic", () => {
  it("reconstructs opening balance from today's expenses and income only", () => {
    const start = "2026-12-01";
    const empty = openingBalanceForJarSetup(140_888_257, start, [], [], []);
    expect(empty).toBe(140_888_257);
    expect(
      openingBalanceForJarSetup(
        140_888_257,
        start,
        [
          tx(
            "expense",
            "food",
            10_000,
            null,
            "expense",
            `${start}T08:15:00+07:00`,
          ),
        ],
        [],
        [],
      ),
    ).toBe(140_898_257);
    expect(
      openingBalanceForJarSetup(
        140_888_257,
        start,
        [
          tx(
            "income",
            "salary",
            2_000_000,
            null,
            "income",
            `${start}T09:00:00+07:00`,
          ),
        ],
        [],
        [],
      ),
    ).toBe(138_888_257);
    expect(
      openingBalanceForJarSetup(
        140_888_257,
        start,
        [
          tx(
            "yesterday",
            "food",
            10_000,
            null,
            "expense",
            "2026-11-30T23:59:00+07:00",
          ),
        ],
        [],
        [],
      ),
    ).toBe(140_888_257);
  });

  it("uses Q3 preset (chốt 30/11) when balance >= 61,5tr and zeros when smaller", () => {
    expect(Q3_TOTAL).toBe(61_500_000);
    expect(buildInitialSeedAmounts(140_948_257)).toEqual({
      du_phong: 38_000_000,
      suc_khoe: 6_500_000,
      qua_le: 8_000_000,
      thiet_yeu: 6_000_000,
      huong_thu: 3_000_000,
    });
    expect(buildInitialSeedAmounts(61_499_999).du_phong).toBe(0);
    expect(buildInitialSeedAmounts(10_000_000)).toEqual({
      du_phong: 0,
      suc_khoe: 0,
      qua_le: 0,
      thiet_yeu: 0,
      huong_thu: 0,
    });
  });

  it("computes remainder, overflow, and excludes zero seed lines", () => {
    const amounts = buildInitialSeedAmounts(140_948_257);
    const summary = computeSeedSummary(140_948_257, amounts);
    expect(summary.used).toBe(61_500_000);
    expect(summary.remainder).toBe(79_448_257);
    expect(summary.overflow).toBe(false);
    expect(summary.canSubmit).toBe(true);

    const lines = buildSeedLines(
      {
        du_phong: "dp",
        suc_khoe: "sk",
        qua_le: "ql",
        thiet_yeu: "ty",
        huong_thu: "ht",
        tang_truong: "tt",
      },
      140_948_257,
      amounts,
    );
    expect(lines).toEqual([
      { jarId: "dp", amount: 38_000_000 },
      { jarId: "sk", amount: 6_500_000 },
      { jarId: "ql", amount: 8_000_000 },
      { jarId: "ty", amount: 6_000_000 },
      { jarId: "ht", amount: 3_000_000 },
      { jarId: "tt", amount: 79_448_257 },
    ]);

    const over = computeSeedSummary(55_500_000, amounts);
    expect(over.overflow).toBe(true);
    expect(over.overAmount).toBe(6_000_000);
    expect(over.canSubmit).toBe(false);
  });

  it("sets startDate = today on default jars (no start-of-month option)", () => {
    const defaults = buildDefaultJarInputs("2026-11-30");
    expect(defaults).toHaveLength(6);
    expect(defaults.every((d) => d.input.startDate === "2026-11-30")).toBe(
      true,
    );
  });

  it("matches expense categories to default jars and falls back to Thiết yếu", () => {
    const matched = matchExpenseCategoriesToDefaultJars([
      cat("1", "Cafe"),
      cat("2", "Bảo hiểm"),
      cat("3", "Quà"),
      cat("4", "Đột xuất"),
      cat("5", "Danh mục lạ"),
      cat("6", "Bảo hiểm sức khỏe"),
      cat("7", "Ô tô"),
      cat("8", "Xe cộ"),
    ]);
    // Q8: Dự phòng không nhận danh mục chi nào.
    expect(matched).toEqual([
      { categoryId: "1", templateKey: "huong_thu" },
      { categoryId: "2", templateKey: "suc_khoe" },
      { categoryId: "3", templateKey: "qua_le" },
      { categoryId: "4", templateKey: "thiet_yeu" },
      { categoryId: "5", templateKey: "thiet_yeu" },
      { categoryId: "6", templateKey: "suc_khoe" },
      { categoryId: "7", templateKey: "thiet_yeu" },
      { categoryId: "8", templateKey: "thiet_yeu" },
    ]);
  });

  it("averages live expense transactions over 12 months with integer floor", () => {
    const averages = averageExpenseByCategory(
      [
        tx("a", "live", 36_001),
        tx("b", "live", 7),
        tx("c", "live", 120_000, "2026-03-01T00:00:00+07:00"),
        tx("d", "deleted-category", 120_000),
      ],
      new Set(["live"]),
    );
    expect(averages).toEqual(new Map([["live", 3_000]]));
    expect(averageExpenseByCategory([], new Set(["live"]))).toEqual(new Map());
  });

  it("moves category averages with their local jar assignment and formats compact VND", () => {
    const categories = [cat("cafe", "Cafe"), cat("food", "Đi chợ")];
    const averages = new Map([
      ["cafe", 2_970_000],
      ["food", 313_000],
    ]);
    const original = totalAverageByJar(categories, averages, new Map());
    expect(original.get("huong_thu")).toBe(2_970_000);
    expect(original.get("thiet_yeu")).toBe(313_000);

    const moved = totalAverageByJar(
      categories,
      averages,
      new Map([["cafe", "du_phong"]]),
    );
    expect(moved.get("huong_thu") ?? 0).toBe(0);
    expect(moved.get("du_phong")).toBe(2_970_000);
    expect(compactVnd(2_970_000)).toBe("2,97tr");
    expect(compactVnd(313_000)).toBe("313k");
    expect(compactVnd(0)).toBe("0");
  });

  it("builds default income rules including fallback default rule", () => {
    const rules = buildDefaultIncomeRulesInput(
      [
        cat("i1", "Lương IT", "income"),
        cat("i2", "Hoàn tiền", "income"),
        cat("i3", "Thưởng", "income"),
      ],
      {
        du_phong: "dp",
        suc_khoe: "sk",
        qua_le: "ql",
        thiet_yeu: "ty",
        huong_thu: "ht",
        tang_truong: "tt",
      },
    );
    const luong = rules.find((r) => r.name === "Lương IT");
    // Q9: Thiết yếu 6,3tr · Sức khỏe 1,45tr · Hưởng thụ 1,5tr · Quà & Lễ 1,2tr · Dự phòng 650k · còn lại Tăng trưởng.
    expect(luong?.lines).toEqual([
      { jarId: "ty", kind: "fixed", value: 6_300_000 },
      { jarId: "sk", kind: "fixed", value: 1_450_000 },
      { jarId: "ht", kind: "fixed", value: 1_500_000 },
      { jarId: "ql", kind: "fixed", value: 1_200_000 },
      { jarId: "dp", kind: "fixed", value: 650_000 },
      { jarId: "tt", kind: "remainder" },
    ]);
    expect(rules.find((r) => r.name === "Thưởng")?.lines).toEqual([
      { jarId: "ht", kind: "percent", value: 2000 },
      { jarId: "tt", kind: "remainder" },
    ]);
    // Q10: Hoàn tiền về Tăng trưởng.
    expect(rules.find((r) => r.name === "Hoàn tiền")?.lines).toEqual([
      { jarId: "tt", kind: "remainder" },
    ]);
    expect(rules.some((r) => (r.categoryIds?.length ?? 0) === 0)).toBe(true);

    const descriptions = describeDefaultIncomeRules();
    expect(descriptions).toEqual([
      "Lương IT: Thiết yếu 6,3tr · Sức khỏe 1,45tr · Hưởng thụ 1,5tr · Quà & Lễ 1,2tr · Dự phòng 650k · Tăng trưởng phần còn lại",
      "Thưởng: Hưởng thụ 20% · Tăng trưởng phần còn lại",
      "Hoàn tiền → 100% Tăng trưởng · Thu khác → 100% Tăng trưởng",
    ]);
    expect(descriptions.join(" ")).not.toContain("4,5tr");
    const salaryFixedLines =
      luong?.lines.filter((line) => line.kind === "fixed") ?? [];
    expect(salaryFixedLines.map((line) => compactVnd(line.value))).toEqual([
      "6,3tr",
      "1,45tr",
      "1,5tr",
      "1,2tr",
      "650k",
    ]);
    const bonusPercentLine = rules
      .find((rule) => rule.name === "Thưởng")
      ?.lines.find((line) => line.kind === "percent");
    expect(bonusPercentLine?.kind).toBe("percent");
    if (bonusPercentLine?.kind === "percent") {
      expect(descriptions[1]).toContain(`${bonusPercentLine.value / 100}%`);
    }
  });
});
