import type { CheckpointListItem, LoanEntryListItem } from "@jars/core";
import { describe, expect, it } from "vitest";
import type { MonthRow } from "../../data/queries";
import { countByType, groupByDay, signedAmount } from "./month-model";

function row(
  id: string,
  occurredAt: string,
  amount: number,
  type: "income" | "expense",
): MonthRow {
  return {
    id,
    occurredAt,
    amount,
    categoryId: `c-${type}`,
    note: null,
    category: { name: type, type, icon: null, color: null },
  } as unknown as MonthRow;
}

describe("month-model", () => {
  const rows = [
    row("a", "2026-11-14T08:56:00+07:00", 28_000, "expense"),
    row("b", "2026-11-12T08:27:00+07:00", 80_000, "expense"),
    row("c", "2026-11-12T09:48:00+07:00", 10_000, "expense"),
    row("d", "2026-11-12T10:00:00+07:00", 1_000_000, "income"),
  ];

  it("groups by VN day, newest first, with signed day totals", () => {
    const groups = groupByDay(rows);
    expect(groups.map((g) => g.label)).toEqual([
      "Thứ Bảy, 14/11",
      "Thứ Năm, 12/11",
    ]);
    expect(groups[0]?.totalText).toBe("−28.000");
    expect(groups[1]?.net).toBe(910_000);
    expect(groups[1]?.totalText).toBe("+910.000");
    expect(groups[1]?.items.map((i) => i.row.id)).toEqual(["d", "c", "b"]);
    expect(groups[1]?.items[0]?.time).toBe("10:00");
    expect(groups[1]?.items[2]?.amountText).toBe("−80.000");
  });

  it("uses VN time for the day boundary (UTC evening = next VN day)", () => {
    const g = groupByDay([
      row("x", "2026-11-13T18:30:00Z", 5_000, "expense"), // 01:30 on the 14th in VN
    ]);
    expect(g[0]?.key).toBe("14/11/2026");
  });

  it("does not mutate input and handles empty", () => {
    const copy = [...rows];
    groupByDay(rows);
    expect(rows).toEqual(copy);
    expect(groupByDay([])).toEqual([]);
  });

  it("signs and counts by type", () => {
    expect(signedAmount(rows[0] as MonthRow)).toBe(-28_000);
    expect(signedAmount(rows[3] as MonthRow)).toBe(1_000_000);
    expect(countByType(rows)).toEqual({ income: 1, expense: 3 });
  });

  it("xen lần chốt đúng giờ, không cộng vào tổng ngày", () => {
    const cps = [
      {
        id: "k1",
        at: "2026-11-12T09:00:00+07:00",
        amount: 134_137_924,
        adjustment: 5_000,
      },
      {
        id: "k0",
        at: "2026-11-01T00:00:00+07:00",
        amount: 100,
        adjustment: null,
      },
    ] as unknown as CheckpointListItem[];
    const groups = groupByDay(rows, cps);
    const day12 = groups.find((g) => g.key === "12/11/2026");
    expect(day12?.entries.map((e) => e.key)).toEqual(["d", "c", "cp-k1", "b"]);
    expect(day12?.net).toBe(910_000);
    expect(day12?.items).toHaveLength(3);
    const cpEntry = day12?.entries[2];
    expect(cpEntry?.kind).toBe("checkpoint");
    if (cpEntry?.kind === "checkpoint") {
      expect(cpEntry.item.sub).toBe("Điều chỉnh +5.000 · 09:00");
      expect(cpEntry.item.amountText).toBe("134.137.924");
    }
    // ngày chỉ có lần chốt: có nhóm, tổng rỗng
    const day1 = groups.find((g) => g.key === "01/11/2026");
    expect(day1?.totalText).toBe("");
    expect(day1?.entries[0]?.kind).toBe("checkpoint");
  });

  it("xen lần ghi mượn/nợ đúng giờ, không cộng vào tổng ngày và số giao dịch", () => {
    const entries = [
      {
        id: "e1",
        loanId: "l1",
        kind: "principal",
        amount: 200_000,
        occurredAt: "2026-11-12T09:00:00+07:00",
        note: null,
        loan: { person: "A", direction: "lend" },
        balanceEffect: -200_000,
      },
      {
        id: "e2",
        loanId: "l1",
        kind: "repayment",
        amount: 50_000,
        occurredAt: "2026-11-05T20:00:00+07:00",
        note: null,
        loan: { person: "A", direction: "lend" },
        balanceEffect: 50_000,
      },
    ] as unknown as LoanEntryListItem[];
    const groups = groupByDay(rows, [], entries);
    const day12 = groups.find((g) => g.key === "12/11/2026");
    expect(day12?.entries.map((e) => e.key)).toEqual([
      "d",
      "c",
      "loan-e1",
      "b",
    ]);
    // Thu/Chi của ngày không đổi so với khi chưa có lần ghi.
    expect(day12?.net).toBe(910_000);
    expect(day12?.totalText).toBe("+910.000");
    expect(day12?.items).toHaveLength(3);
    const loanEntry = day12?.entries[2];
    expect(loanEntry?.kind).toBe("loan");
    if (loanEntry?.kind === "loan") {
      expect(loanEntry.item.time).toBe("09:00");
      expect(loanEntry.item.row.amountText).toBe("−200.000");
      expect(loanEntry.item.row.sub).toBe("Cho mượn · không tính chi/thu");
    }
    // Ngày chỉ có lần ghi mượn/nợ: có nhóm, tổng ngày rỗng.
    const day5 = groups.find((g) => g.key === "05/11/2026");
    expect(day5?.totalText).toBe("");
    expect(day5?.net).toBe(0);
    expect(day5?.items).toEqual([]);
    expect(day5?.entries[0]?.kind).toBe("loan");
    // Không có lần ghi thì kết quả y như cũ.
    expect(groupByDay(rows, [], [])).toEqual(groupByDay(rows));
  });
});
