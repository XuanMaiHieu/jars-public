import { describe, expect, it } from "vitest";
import { billStatus } from "./status";

describe("trạng thái khoản cố định trong tháng (PRD-07 §3.4, §6 #10)", () => {
  it("trả về skipped khi skip có hiệu lực", () => {
    expect(
      billStatus({
        amount: 3_000_000,
        paidAmount: 0,
        paidCount: 0,
        lastPaidDate: null,
        skipped: true,
        dueDate: "2026-12-05",
        today: "2026-12-10",
      }),
    ).toEqual({ kind: "skipped" });
  });

  it("trả về overpaid kèm số tiền dư, số lần và ngày cuối khi đã chi > số tiền", () => {
    expect(
      billStatus({
        amount: 68_000,
        paidAmount: 100_000,
        paidCount: 1,
        lastPaidDate: "2026-12-02",
        skipped: false,
        dueDate: "2026-12-27",
        today: "2026-12-10",
      }),
    ).toEqual({
      kind: "overpaid",
      paidAmount: 100_000,
      overpaidAmount: 32_000,
      paidCount: 1,
      lastPaidDate: "2026-12-02",
    });
  });

  it("trả về paid kèm số lần và ngày cuối khi đã chi đúng bằng số tiền (kể cả chi nhiều lần)", () => {
    expect(
      billStatus({
        amount: 3_000_000,
        paidAmount: 3_000_000,
        paidCount: 2,
        lastPaidDate: "2026-12-15",
        skipped: false,
        dueDate: "2026-12-05",
        today: "2026-12-20",
      }),
    ).toEqual({
      kind: "paid",
      paidAmount: 3_000_000,
      paidCount: 2,
      lastPaidDate: "2026-12-15",
    });
  });

  it("trả về underpaid kèm số tiền thiếu khi 0 < đã chi < số tiền (vd chi thiếu 2,5tr/3tr hoặc sửa mức tiền #10)", () => {
    expect(
      billStatus({
        amount: 3_000_000,
        paidAmount: 2_500_000,
        paidCount: 1,
        lastPaidDate: "2026-12-02",
        skipped: false,
        dueDate: "2026-12-05",
        today: "2026-12-10",
      }),
    ).toEqual({
      kind: "underpaid",
      paidAmount: 2_500_000,
      shortfall: 500_000,
      paidCount: 1,
      lastPaidDate: "2026-12-02",
    });
  });

  it("trả về upcoming kèm số ngày còn khi chưa chi và hôm nay ≤ ngày chi (kể cả đúng ngày chi)", () => {
    expect(
      billStatus({
        amount: 68_000,
        paidAmount: 0,
        paidCount: 0,
        lastPaidDate: null,
        skipped: false,
        dueDate: "2026-12-27",
        today: "2026-12-24",
      }),
    ).toEqual({
      kind: "upcoming",
      dueDate: "2026-12-27",
      daysUntilDue: 3,
    });

    expect(
      billStatus({
        amount: 68_000,
        paidAmount: 0,
        paidCount: 0,
        lastPaidDate: null,
        skipped: false,
        dueDate: "2026-12-27",
        today: "2026-12-27",
      }),
    ).toEqual({
      kind: "upcoming",
      dueDate: "2026-12-27",
      daysUntilDue: 0,
    });
  });

  it("trả về overdue kèm số ngày quá dương khi chưa chi và hôm nay > ngày chi", () => {
    expect(
      billStatus({
        amount: 3_000_000,
        paidAmount: 0,
        paidCount: 0,
        lastPaidDate: null,
        skipped: false,
        dueDate: "2026-12-05",
        today: "2026-12-07",
      }),
    ).toEqual({
      kind: "overdue",
      dueDate: "2026-12-05",
      daysOverdue: 2,
    });
  });
});
