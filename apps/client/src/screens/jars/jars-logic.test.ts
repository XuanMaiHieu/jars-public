import type { JarDetail, JarView } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  buildJarLedgerDays,
  buildSparklinePaths,
  buildSpendJarCardModel,
  hasMonthlyJarIn,
  partitionOverviewJars,
  pickDonorJar,
} from "./jars-logic";

function jar(over: Partial<JarView> = {}): JarView {
  return {
    id: "j1",
    name: "Hưởng thụ",
    icon: "celebration",
    color: "#F7B267",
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
    balance: 820_000,
    monthIn: 1_400_000,
    monthSpent: 900_000,
    monthOut: 900_000,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: null,
    ...over,
  };
}

describe("jars-logic", () => {
  it("shows monthly jar-in only when the amount is nonzero", () => {
    expect(hasMonthlyJarIn(0)).toBe(false);
    expect(hasMonthlyJarIn(1)).toBe(true);
    expect(hasMonthlyJarIn(-1)).toBe(true);
  });
  it("partitions saving, spend, and standalone goals in sortOrder", () => {
    const s = jar({
      id: "s1",
      name: "Tăng trưởng",
      kind: "saving",
      sortOrder: 5,
    });
    const a = jar({ id: "a", name: "Hưởng thụ", kind: "spend", sortOrder: 1 });
    const g = jar({ id: "g", name: "Xe", kind: "goal", sortOrder: 2 });
    const p = partitionOverviewJars([s, g, a]);
    expect(p.savingJar?.id).toBe("s1");
    expect(p.spendJars.map((x) => x.id)).toEqual(["a"]);
    expect(p.standaloneGoals.map((x) => x.id)).toEqual(["g"]);
  });

  it("picks Dự phòng first, then Tăng trưởng when a jar is negative", () => {
    const neg = jar({ id: "ty", name: "Thiết yếu", balance: -185_000 });
    const dp = jar({ id: "dp", name: "Dự phòng", balance: 40_000_000 });
    const tt = jar({
      id: "tt",
      name: "Tăng trưởng",
      kind: "saving",
      balance: 90_000_000,
    });
    expect(pickDonorJar("ty", [neg, tt, dp])?.id).toBe("dp");
    expect(pickDonorJar("ty", [neg, tt])?.id).toBe("tt");
  });

  it("builds spend jar card with monthIn (including goal feed) and negative donor hint", () => {
    const neg = jar({
      id: "ty",
      name: "Thiết yếu",
      balance: -185_000,
      monthIn: 4_500_000,
      monthSpent: 4_865_000,
    });
    const dp = jar({ id: "dp", name: "Dự phòng", balance: 40_000_000 });
    const model = buildSpendJarCardModel(neg, [neg, dp]);
    expect(model.isNegative).toBe(true);
    expect(model.donor?.id).toBe("dp");
    expect(model.barPct).toBe(100);
    expect(model.monthSubline).toBe("Tháng này: nạp 4,5tr · chi 4,87tr");
  });

  it("generates sparkline SVG paths", () => {
    const p = buildSparklinePaths([89_000_000, 95_000_000, 124_000_000]);
    expect(p.lineD.startsWith("M")).toBe(true);
    expect(p.areaD.endsWith("Z")).toBe(true);
  });

  it("builds ledger days newest first with carryIn balance", () => {
    const detail: JarDetail = {
      ...jar(),
      categoryIds: [],
      entryPeers: {},
      history: [
        { month: "2027-02", balance: 922_000 },
        { month: "2027-03", balance: 820_000 },
      ],
      entries: [
        {
          id: "e0",
          jarId: "j1",
          kind: "seed",
          amount: 500_000,
          occurredAt: "2027-03-01T08:00:00+07:00",
          sourceTxId: null,
          transferGroup: null,
          note: null,
          updatedAt: "2027-03-01T08:00:00Z",
          deletedAt: null,
          origin: "web",
        },
        {
          id: "e1",
          jarId: "j1",
          kind: "allocate",
          amount: 1_400_000,
          occurredAt: "2027-03-05T09:00:00+07:00",
          sourceTxId: "tx0",
          transferGroup: null,
          note: null,
          updatedAt: "2027-03-05T09:00:00Z",
          deletedAt: null,
          origin: "web",
        },
      ],
      transactions: [
        {
          id: "t1",
          occurredAt: "2027-03-16T16:22:00+07:00",
          categoryId: "c1",
          amount: 45_000,
          note: null,
          updatedAt: "2027-03-16T16:22:00Z",
          deletedAt: null,
          origin: "web",
          overridden: true,
          category: {
            name: "Cafe",
            type: "expense",
            icon: "coffee",
            color: "#D4A373",
          },
        },
      ],
    };
    const res = buildJarLedgerDays(detail, new Map());
    expect(res.carryInBalance).toBe(922_000);
    expect(res.days).toHaveLength(3);
    expect(res.days[0]?.day).toBe("2027-03-16");
    expect(res.days[0]?.endBalance).toBe(
      922_000 + 500_000 + 1_400_000 - 45_000,
    );
    expect(res.days[0]?.rows[0]?.overridden).toBe(true);
    expect(res.days[2]?.rows[0]?.title).toBe("Chia số dư ban đầu");
  });

  it("tính đúng số dư chạy theo từng dòng khi có nhiều biến động trong cùng 1 ngày", () => {
    const ty = jar({ id: "ty", name: "Thiết yếu", icon: "home" });
    const detail: JarDetail = {
      ...jar({ id: "tt", name: "Tăng trưởng", kind: "saving" }),
      categoryIds: [],
      history: [
        { month: "2026-11", balance: 6_000_000 },
        { month: "2026-12", balance: 6_000_000 },
      ],
      entries: [
        {
          id: "e-seed",
          jarId: "tt",
          kind: "seed",
          amount: 1_000_000,
          occurredAt: "2026-12-01T10:11:00+07:00",
          sourceTxId: null,
          transferGroup: null,
          note: null,
          updatedAt: "2026-12-01T03:11:00Z",
          deletedAt: null,
          origin: "web",
        },
        {
          id: "e-xfer",
          jarId: "tt",
          kind: "transfer",
          amount: 200_000,
          occurredAt: "2026-12-01T10:12:00+07:00",
          sourceTxId: null,
          transferGroup: "g1",
          note: "Bù ăn sáng",
          updatedAt: "2026-12-01T03:12:00Z",
          deletedAt: null,
          origin: "web",
        },
      ],
      entryPeers: {
        "e-xfer": [{ jarId: "ty", amount: -200_000, jarName: "Thiết yếu" }],
      },
      transactions: [
        {
          id: "tx-1",
          occurredAt: "2026-12-01T08:15:00+07:00",
          categoryId: "c1",
          amount: 50_000,
          note: "Ăn sáng",
          updatedAt: "2026-12-01T01:15:00Z",
          deletedAt: null,
          origin: "android",
          overridden: false,
          category: {
            name: "Ăn sáng",
            type: "expense",
            icon: "restaurant",
            color: "#F7B267",
          },
        },
      ],
    };

    const res = buildJarLedgerDays(detail, new Map([["ty", ty]]));
    expect(res.days).toHaveLength(1);
    const day = res.days[0];
    expect(day?.endBalance).toBe(7_150_000);
    // Hiển thị mới nhất trước: 10:12 (+200k) -> 10:11 (+1tr) -> 08:15 (-50k)
    expect(day?.rows.map((r) => r.id)).toEqual([
      "entry:e-xfer",
      "entry:e-seed",
      "tx:tx-1",
    ]);
    expect(day?.rows[2]).toMatchObject({
      balanceBefore: 6_000_000,
      balanceAfter: 5_950_000,
    });
    expect(day?.rows[1]).toMatchObject({
      balanceBefore: 5_950_000,
      balanceAfter: 6_950_000,
    });
    expect(day?.rows[0]).toMatchObject({
      title: "Nhận chuyển từ Thiết yếu",
      balanceBefore: 6_950_000,
      balanceAfter: 7_150_000,
    });
  });

  it("formatSavingJarSubline hiện thêm phần mượn·nợ và đầu tư khi khác 0", async () => {
    const { formatSavingJarSubline } = await import("./jars-logic");
    expect(
      formatSavingJarSubline({ monthIn: 5_000_000, loanNet: 0, investNet: 0 }),
    ).toBe("Tháng này: nạp 5.000.000");
    expect(
      formatSavingJarSubline({
        monthIn: 5_000_000,
        loanNet: -200_000,
        investNet: -14_050_000,
      }),
    ).toBe("Tháng này: nạp 5.000.000 · mượn·nợ −200.000 · đầu tư −14.050.000");
  });

  it("hiện dòng Ngoài cố định · giữ … cho N khoản khi hũ có khoản cố định", () => {
    const withBills = jar({
      balance: 2_940_000,
      bills: {
        month: "2026-12",
        reserved: 1_080_000,
        available: 1_860_000,
        items: [
          {
            bill: {
              id: "b1",
              jarId: "j1",
              name: "Internet",
              amount: 250_000,
              dueDay: 10,
              categoryId: null,
              startMonth: "2026-01",
              endMonth: null,
              sortOrder: 0,
              updatedAt: "2026-12-01T00:00:00Z",
              deletedAt: null,
              origin: "web",
            },
            month: "2026-12",
            isPreviousMonth: false,
            dueDate: "2026-12-10",
            paidAmount: 0,
            paidCount: 0,
            lastPaidDate: null,
            invalidMarkCount: 0,
            skipped: false,
            remaining: 250_000,
            status: {
              kind: "upcoming",
              dueDate: "2026-12-10",
              daysUntilDue: 5,
            },
            marks: [],
          },
        ],
      },
    });
    expect(buildSpendJarCardModel(withBills, [withBills]).billsCardLine).toBe(
      "Ngoài cố định 1,86tr · giữ 1,08tr cho 1 khoản",
    );
    expect(buildSpendJarCardModel(jar(), [jar()]).billsCardLine).toBeNull();
  });

  it("hiện số còn theo giới hạn tháng và tách riêng dòng giữ cố định khi hũ có monthlyLimitStatus", () => {
    const limited = jar({
      monthlyLimit: 4_000_000,
      monthlyLimitStatus: {
        month: "2026-12",
        limit: 4_000_000,
        spent: 1_200_000,
        billExcluded: 0,
        billOverpay: 0,
        remaining: 2_800_000,
        freeBalance: 5_000_000,
        spendableNow: 2_800_000,
        pct: 30,
        daysLeft: 20,
        perDay: 140_000,
        status: "ok",
      },
      bills: {
        month: "2026-12",
        reserved: 3_200_000,
        available: 5_000_000,
        items: [
          {
            bill: {
              id: "b1",
              jarId: "j1",
              name: "Tiền nhà",
              amount: 3_200_000,
              dueDay: 5,
              categoryId: null,
              startMonth: "2026-01",
              endMonth: null,
              sortOrder: 0,
              updatedAt: "2026-12-01T00:00:00Z",
              deletedAt: null,
              origin: "web",
            },
            month: "2026-12",
            isPreviousMonth: false,
            dueDate: "2026-12-05",
            paidAmount: 0,
            paidCount: 0,
            lastPaidDate: null,
            invalidMarkCount: 0,
            skipped: false,
            remaining: 3_200_000,
            status: {
              kind: "upcoming",
              dueDate: "2026-12-05",
              daysUntilDue: 5,
            },
            marks: [],
          },
        ],
      },
    });
    const m = buildSpendJarCardModel(limited, [limited]);
    expect(m.monthSubline).toBe("Tháng này còn 2,8tr / 4tr");
    expect(m.billsCardLine).toBe("Giữ 3,2tr cho 1 khoản cố định");
    expect(m.barPct).toBe(30);
    expect(m.isHighRatio).toBe(false);
  });
});
