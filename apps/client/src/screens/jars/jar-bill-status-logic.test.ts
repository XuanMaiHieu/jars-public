import type { JarBillItemView } from "@jars/core";
import { describe, expect, it } from "vitest";
import { BILL_ACTION_LABELS, billStatusDisplay } from "./jar-bill-status-logic";

export function billItem(
  status: JarBillItemView["status"],
  previous = false,
): JarBillItemView {
  return {
    bill: {
      id: "bill",
      jarId: "jar",
      name: "Internet",
      amount: 300_000,
      dueDay: 20,
      categoryId: null,
      startMonth: "2026-01",
      endMonth: null,
      sortOrder: 0,
      updatedAt: "2026-12-01T00:00:00Z",
      deletedAt: null,
      origin: "web",
    },
    month: previous ? "2026-11" : "2026-12",
    isPreviousMonth: previous,
    dueDate: "2026-12-20",
    paidAmount: 0,
    paidCount: 0,
    lastPaidDate: null,
    invalidMarkCount: 0,
    skipped: false,
    remaining:
      status.kind === "skipped" ||
      status.kind === "paid" ||
      status.kind === "overpaid"
        ? 0
        : 300_000,
    status,
    marks: [],
  };
}

describe("billStatusDisplay", () => {
  it("nhãn hành động khoản cố định đúng design", () => {
    expect(BILL_ACTION_LABELS).toEqual({
      mark: "Đánh dấu đã chi",
      skip: "Bỏ qua tháng này",
      edit: "Sửa",
      "view-transactions": "Xem giao dịch",
      unmark: "Bỏ đánh dấu",
      "mark-more": "Đánh dấu thêm",
      unskip: "Huỷ bỏ qua",
    });
  });
  it("sắp tới có biểu tượng event và màu thường", () => {
    expect(
      billStatusDisplay(
        billItem({ kind: "upcoming", dueDate: "2026-12-20", daysUntilDue: 8 }),
      ),
    ).toMatchObject({
      label: "Còn 8 ngày (20/12)",
      tone: "normal",
      icon: "event",
      actions: ["mark", "skip", "edit"],
    });
  });
  it("quá ngày mới dùng màu cảnh báo", () => {
    expect(
      billStatusDisplay(
        billItem({ kind: "overdue", dueDate: "2026-12-20", daysOverdue: 2 }),
      ),
    ).toMatchObject({
      label: "Quá 2 ngày — vẫn giữ tiền",
      tone: "warn",
    });
  });
});

describe("khoản đã chi", () => {
  it("chi đủ nhiều lần hiện ngày cuối", () => {
    expect(
      billStatusDisplay(
        billItem({
          kind: "paid",
          paidAmount: 300_000,
          paidCount: 2,
          lastPaidDate: "2026-12-15",
        }),
      ).label,
    ).toBe("✓ Đã chi 2 lần, lần cuối 15/12");
  });
  it("chi dư hiện số dư", () => {
    expect(
      billStatusDisplay(
        billItem({
          kind: "overpaid",
          paidAmount: 320_000,
          overpaidAmount: 20_000,
          paidCount: 1,
          lastPaidDate: "2026-12-02",
        }),
      ).label,
    ).toBe("✓ Đã chi 02/12 · dư 20.000");
  });
  it("chi thiếu dùng màu thường và có nút đánh dấu thêm", () => {
    expect(
      billStatusDisplay(
        billItem({
          kind: "underpaid",
          paidAmount: 270_000,
          shortfall: 30_000,
          paidCount: 1,
          lastPaidDate: "2026-12-02",
        }),
      ),
    ).toMatchObject({
      label: "Chi thiếu 30.000",
      tone: "normal",
      actions: ["mark-more", "view-transactions", "unmark", "edit"],
    });
  });
});

describe("khoản bỏ qua và tháng trước", () => {
  it("bỏ qua cho phép huỷ", () => {
    expect(billStatusDisplay(billItem({ kind: "skipped" })).actions).toEqual([
      "unskip",
      "edit",
    ]);
  });
  it("tháng trước có giải thích không giữ tiền", () => {
    expect(
      billStatusDisplay(
        billItem(
          { kind: "overdue", dueDate: "2026-11-20", daysOverdue: 12 },
          true,
        ),
      ),
    ).toMatchObject({
      previousMonthLine: "Tháng 11 · Internet chưa đánh dấu",
      previousMonthNote: "Không giữ tiền — chỉ để đánh dấu muộn",
      previousMonthAction: "Đánh dấu",
    });
  });
});
