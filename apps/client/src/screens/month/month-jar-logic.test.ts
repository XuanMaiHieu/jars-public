import type { JarsOverview, JarView } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  buildMonthJarStrip,
  buildMonthLimitSummaryLine,
} from "./month-jar-logic";

function jar(id: string, name: string, over: Partial<JarView> = {}): JarView {
  return {
    id,
    name,
    icon: "savings",
    color: "#67D4F0",
    kind: "spend",
    parentId: null,
    startDate: "2026-11-30",
    target: null,
    deadline: null,
    feedBps: null,
    status: "active",
    sortOrder: 0,
    updatedAt: "2026-11-30T00:00:00Z",
    deletedAt: null,
    origin: "web",
    balance: 1_000_000,
    monthIn: 2_000_000,
    monthSpent: 1_000_000,
    monthOut: 1_000_000,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: null,
    ...over,
  };
}

describe("month-jar-logic", () => {
  it("returns null when no jars are configured", () => {
    const empty: JarsOverview = {
      month: "2027-03",
      balance: 0,
      unallocated: 0,
      jars: [],
      uncategorizedSpend: { amount: 0, count: 0, categories: [] },
      pendingIncome: 0,
    };
    expect(buildMonthJarStrip(empty, "#F5B83D")).toBeNull();
  });

  it("picks up to 3 spend jars prioritizing negative, Hưởng thụ, Thiết yếu + Tăng trưởng footer", () => {
    const overview: JarsOverview = {
      month: "2027-03",
      balance: 179_000_000,
      unallocated: 300_000,
      jars: [
        jar("dp", "Dự phòng", { balance: 41_150_000, sortOrder: 4 }),
        jar("sk", "Sức khỏe", { balance: 3_420_000, sortOrder: 2 }),
        jar("ty", "Thiết yếu", {
          balance: -185_000,
          monthIn: 4_500_000,
          monthSpent: 4_865_000,
          sortOrder: 1,
        }),
        jar("ht", "Hưởng thụ", {
          balance: 820_000,
          monthIn: 1_400_000,
          monthSpent: 900_000,
          sortOrder: 0,
        }),
        jar("tt", "Tăng trưởng", {
          kind: "saving",
          balance: 124_080_257,
          monthIn: 4_683_000,
          sortOrder: 5,
        }),
      ],
      uncategorizedSpend: { amount: 0, count: 0, categories: [] },
      pendingIncome: 1,
    };
    const model = buildMonthJarStrip(overview, "#F5B83D");
    expect(model?.rows).toHaveLength(3);
    expect(model?.rows[0]?.id).toBe("ty");
    expect(model?.rows[0]?.isNegative).toBe(true);
    expect(model?.rows[1]?.id).toBe("ht");
    expect(model?.growth?.balanceShort).toBe("124,08tr");
    expect(model?.growth?.monthInShort).toBe("4,68tr");
    expect(model?.growth?.showMonthIn).toBe(true);
  });
  it("hides the Tăng trưởng month-in chip when nothing came in this month (J-56a)", () => {
    const overview: JarsOverview = {
      month: "2026-12",
      balance: 100_000_000,
      unallocated: 0,
      jars: [
        jar("ht", "Hưởng thụ", { balance: 3_000_000 }),
        jar("tt", "Tăng trưởng", {
          kind: "saving",
          balance: 97_000_000,
          monthIn: 0,
          sortOrder: 5,
        }),
      ],
      uncategorizedSpend: { amount: 0, count: 0, categories: [] },
      pendingIncome: 0,
    };
    const model = buildMonthJarStrip(overview, "#F5B83D");
    expect(model?.growth?.showMonthIn).toBe(false);
  });

  it("tổng hợp 1 dòng giới hạn tháng và tô thanh theo monthlyLimitStatus khi hũ có giới hạn", () => {
    const sum = buildMonthLimitSummaryLine({
      month: "2026-12",
      jarCount: 1,
      totalLimit: 4_000_000,
      totalSpent: 1_200_000,
      totalRemaining: 2_800_000,
      pct: 30,
      status: "ok",
    });
    expect(sum).toEqual({
      text: "Giới hạn tháng 12 · còn 2,8tr / 4tr",
      over: false,
    });

    const overOverview: JarsOverview = {
      month: "2026-12",
      balance: 10_000_000,
      unallocated: 0,
      jars: [
        jar("ty", "Thiết yếu", {
          monthlyLimit: 4_000_000,
          monthlyLimitStatus: {
            month: "2026-12",
            limit: 4_000_000,
            spent: 4_300_000,
            billExcluded: 0,
            billOverpay: 0,
            remaining: -300_000,
            freeBalance: 5_000_000,
            spendableNow: -300_000,
            pct: 107.5,
            daysLeft: 5,
            perDay: 0,
            status: "over",
          },
        }),
      ],
      uncategorizedSpend: { amount: 0, count: 0, categories: [] },
      pendingIncome: 0,
      monthlyLimitSummary: {
        month: "2026-12",
        jarCount: 1,
        totalLimit: 4_000_000,
        totalSpent: 4_300_000,
        totalRemaining: -300_000,
        pct: 107.5,
        status: "over",
      },
    };
    const m = buildMonthJarStrip(overOverview, "#22C55E");
    expect(m?.limitSummaryLine).toBe("Vượt giới hạn tháng 12 +0,3tr");
    expect(m?.limitSummaryOver).toBe(true);
    expect(m?.rows[0]).toMatchObject({
      limitCaption: "vượt 0,3tr",
      limitOver: true,
      barColor: "warn",
      barPct: 100,
    });
  });
});
