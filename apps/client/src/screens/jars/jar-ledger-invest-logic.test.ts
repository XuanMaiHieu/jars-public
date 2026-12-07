import type { InvestmentEntryListItem, JarDetail } from "@jars/core";
import { describe, expect, it } from "vitest";
import { buildJarLedgerDays } from "./jar-ledger-logic";

function makeSavingDetail(over: Partial<JarDetail> = {}): JarDetail {
  return {
    id: "saving-1",
    name: "Tăng trưởng",
    kind: "saving",
    icon: "potted_plant",
    color: "#4ADE80",
    parentId: null,
    target: null,
    deadline: null,
    startDate: "2026-12-01",
    feedBps: null,
    feedMonthly: null,
    renewMonths: null,
    status: "active",
    sortOrder: 0,
    updatedAt: "2026-12-06T00:00:00+07:00",
    deletedAt: null,
    origin: "web",
    balance: 98_500_000,
    monthIn: 13_000_000,
    monthSpent: 0,
    monthOut: 0,
    loanNet: 0,
    investNet: -14_200_000,
    children: [],
    progress: null,
    categoryIds: [],
    entries: [
      {
        id: "ent-1",
        jarId: "saving-1",
        kind: "allocate",
        amount: 13_000_000,
        occurredAt: "2026-12-01T09:00:00+07:00",
        sourceTxId: "tx-inc",
        transferGroup: null,
        note: null,
        updatedAt: "2026-12-01T09:00:00+07:00",
        deletedAt: null,
        origin: "web",
      },
    ],
    entryPeers: {},
    transactions: [],
    history: [
      { month: "2026-11", balance: 99_700_000 },
      { month: "2026-12", balance: 98_500_000 },
    ],
    ...over,
  };
}

describe("jar-ledger-logic (đổi tài sản Đầu tư)", () => {
  it("trộn giao dịch mua/bán đầu tư vào sổ Tăng trưởng và tính đúng số dư cuối ngày", () => {
    const entries: InvestmentEntryListItem[] = [
      {
        id: "inv-e1",
        investmentId: "pos-gold",
        kind: "buy",
        qtyMilli: 2000,
        amount: 16_600_000,
        occurredAt: "2026-12-06T14:20:00+07:00",
        note: null,
        updatedAt: "2026-12-06T14:20:00+07:00",
        deletedAt: null,
        origin: "web",
        investment: {
          name: "Vàng nhẫn SJC",
          product: "ring",
          provider: "phuquy",
        },
        balanceEffect: -16_600_000,
      },
      {
        id: "inv-e2",
        investmentId: "pos-silver",
        kind: "sell",
        qtyMilli: 10_000,
        amount: 2_400_000,
        occurredAt: "2026-12-06T10:15:00+07:00",
        note: null,
        updatedAt: "2026-12-06T10:15:00+07:00",
        deletedAt: null,
        origin: "web",
        investment: {
          name: "Bạc Phú Quý",
          product: "silver_1l",
          provider: "phuquy",
        },
        balanceEffect: 2_400_000,
      },
      {
        id: "inv-old",
        investmentId: "pos-gold",
        kind: "buy",
        qtyMilli: 1000,
        amount: 8_000_000,
        occurredAt: "2026-11-28T10:00:00+07:00",
        note: null,
        updatedAt: "2026-11-28T10:00:00+07:00",
        deletedAt: null,
        origin: "web",
        investment: {
          name: "Vàng nhẫn SJC",
          product: "ring",
          provider: "phuquy",
        },
        balanceEffect: -8_000_000,
      },
    ];

    const summary = buildJarLedgerDays(makeSavingDetail(), new Map(), entries);
    expect(summary.days.map((d) => d.day)).toEqual([
      "2026-12-06",
      "2026-12-01",
    ]);
    const day06 = summary.days[0];
    expect(day06?.endBalance).toBe(98_500_000);
    expect(day06?.rows.map((r) => r.kind)).toEqual([
      "invest-buy",
      "invest-sell",
    ]);
    expect(day06?.rows[0]?.badge).toBe("Đổi tài sản");
    expect(day06?.rows[0]?.subtitle).toBe("Tiền mặt → 2 chỉ · 14:20");
    expect(day06?.rows[1]?.subtitle).toBe("1 lượng → tiền mặt · 10:15");
    expect(summary.days[1]?.endBalance).toBe(112_700_000);
  });
});
