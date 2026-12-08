import { describe, expect, it } from "vitest";
import { billItem } from "./jar-bill-status-logic.test";
import {
  BILL_SECTION_LABELS,
  billsSummaryDisplay,
  formatBillDueDayLabel,
  formatBillsSectionTitle,
} from "./jar-bills-summary-logic";

describe("billsSummaryDisplay", () => {
  it("ẩn dòng thẻ nếu tháng này không có khoản", () => {
    expect(
      billsSummaryDisplay({
        month: "2026-12",
        reserved: 0,
        available: 100_000,
        items: [],
      }).cardLine,
    ).toBeNull();
  });
});

describe("thứ tự khoản cố định", () => {
  it("sắp quá ngày trước chi thiếu, sắp tới, đã chi, bỏ qua và tách tháng trước", () => {
    const items = [
      billItem({ kind: "skipped" }),
      billItem({
        kind: "paid",
        paidAmount: 300_000,
        paidCount: 1,
        lastPaidDate: "2026-12-02",
      }),
      billItem({ kind: "upcoming", dueDate: "2026-12-20", daysUntilDue: 8 }),
      billItem({
        kind: "underpaid",
        paidAmount: 100_000,
        shortfall: 200_000,
        paidCount: 1,
        lastPaidDate: "2026-12-02",
      }),
      billItem({ kind: "overdue", dueDate: "2026-12-01", daysOverdue: 2 }),
      billItem(
        { kind: "overdue", dueDate: "2026-11-20", daysOverdue: 12 },
        true,
      ),
    ];
    const display = billsSummaryDisplay({
      month: "2026-12",
      reserved: 1_080_000,
      available: 1_860_000,
      items,
    });
    expect(display.currentItems.map((item) => item.status.kind)).toEqual([
      "overdue",
      "underpaid",
      "upcoming",
      "paid",
      "skipped",
    ]);
    expect(display.previousItems).toHaveLength(1);
    expect(display.cardLine).toBe(
      "Ngoài cố định 1,86tr · giữ 1,08tr cho 3 khoản",
    );
    expect(display.reservedLine).toBe("Giữ cố định 1.080.000");
    expect(display.availableLine).toBe("Ngoài cố định 1.860.000");
    expect(display).toMatchObject({
      balanceLabel: "Tổng trong hũ",
      reservedLabel: "Giữ cố định",
      reservedValue: "1.080.000",
      availableLabel: "Ngoài cố định",
      availableValue: "1.860.000",
      availableNegative: false,
    });
    expect(formatBillsSectionTitle("2026-12")).toBe("Khoản cố định · tháng 12");
    expect(formatBillDueDayLabel(5)).toBe("ngày 5");
    expect(BILL_SECTION_LABELS.addDesktop).toBe("Thêm khoản");
  });
});
