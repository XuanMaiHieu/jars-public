import type { BillCandidateView } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  BILL_MARK_COPY,
  billCandidateHint,
  billCandidateList,
  billCandidateRowDisplay,
  billMarkChoice,
  billMarkMonths,
  billMarkPanelTitle,
  billMarkSheetTitle,
  billSuggestionDisplay,
  billSuggestionSavedLine,
  canSkipBill,
} from "./jar-bill-mark-logic";
import { billItem } from "./jar-bill-status-logic.test";

const candidate: BillCandidateView = {
  transactionId: "tx",
  occurredAt: "2026-12-02T00:00:00+07:00",
  date: "2026-12-02",
  amount: 300_000,
  note: null,
  categoryId: "cat",
  categoryName: "Mạng",
  sameCategory: true,
  amountDiff: 0,
  daysDiff: 1,
  assignedBillId: null,
  assignedBillName: null,
  assignedMonth: null,
};

describe("logic đánh dấu khoản", () => {
  it("hiện ba ứng viên đầu và số lượng tất cả", () => {
    expect(
      billCandidateList([candidate, candidate, candidate, candidate]),
    ).toMatchObject({
      firstThree: [candidate, candidate, candidate],
      moreLabel: "Xem tất cả giao dịch hợp lệ (4)",
    });
  });
  it("hỏi chuyển khoản và chỉ thêm force sau khi xác nhận", () => {
    const item = billItem({
      kind: "upcoming",
      dueDate: "2026-12-20",
      daysUntilDue: 8,
    });
    const assigned = {
      ...candidate,
      assignedBillId: "other",
      assignedBillName: "Google One",
      assignedMonth: "2026-12",
    };
    expect(
      billMarkChoice({ item, candidate: assigned, currentMonth: "2026-12" }),
    ).toMatchObject({
      question:
        "Giao dịch này đang gắn cho Google One tháng 12 — chuyển sang Internet?",
      buttonLabel: "Chuyển sang Internet",
      transferNote: 'Google One sẽ quay lại "chưa chi".',
      input: { billId: "bill", month: "2026-12", transactionId: "tx" },
    });
    expect(
      billMarkChoice({
        item,
        candidate: assigned,
        currentMonth: "2026-12",
        confirmedTransfer: true,
      }).input.force,
    ).toBe(true);
  });
});

describe("chọn tháng và gợi ý khoản", () => {
  it("nhãn tháng và gợi ý ứng viên khớp tháng được chọn", () => {
    const item = billItem({
      kind: "upcoming",
      dueDate: "2026-12-20",
      daysUntilDue: 8,
    });
    expect(billMarkMonths(item, "2026-12")).toEqual([
      { month: "2026-12", label: "Tháng 12" },
      { month: "2026-11", label: "Tháng 11 (muộn)" },
    ]);
    expect(billCandidateHint("Thiết yếu", "2026-12", "2026-12")).toBe(
      "Giao dịch chi Thiết yếu trong tháng 12, chưa đánh dấu",
    );
    expect(billCandidateHint("Thiết yếu", "2026-12", "2026-11")).toBe(
      "Giao dịch chi Thiết yếu trong tháng 11 hoặc 7 ngày đầu tháng 12",
    );
  });
  it("cho chọn tháng trước và ẩn bỏ qua sau khi đã chi", () => {
    const item = billItem({
      kind: "underpaid",
      paidAmount: 100_000,
      shortfall: 200_000,
      paidCount: 1,
      lastPaidDate: "2026-12-02",
    });
    expect(
      billMarkMonths(item, "2026-12").map((choice) => choice.month),
    ).toEqual(["2026-12", "2026-11"]);
    expect(canSkipBill({ ...item, paidAmount: 100_000 })).toBe(false);
    expect(
      billMarkChoice({
        item: { ...item, month: "2026-11" },
        candidate,
        currentMonth: "2026-12",
      }).buttonLabel,
    ).toBe("Đánh dấu cho tháng 11");
    expect(
      billMarkMonths(
        { ...item, bill: { ...item.bill, endMonth: "2026-11" } },
        "2026-12",
      ),
    ).toEqual([{ month: "2026-11", label: "Tháng 11 (muộn)" }]);
  });
});

describe("gợi ý đánh dấu sau khi lưu chi", () => {
  it("gợi ý sau lưu chi có lựa chọn khoản khác", () => {
    const bill = billItem({
      kind: "upcoming",
      dueDate: "2026-12-20",
      daysUntilDue: 8,
    }).bill;
    expect(
      billSuggestionDisplay({
        transactionId: "tx",
        jarId: "jar",
        month: "2026-12",
        primary: bill,
        others: [bill],
      }),
    ).toEqual({
      question: "Đánh dấu là Internet tháng 12?",
      action: "Đánh dấu",
      otherAction: "Khoản khác",
      dismissAction: "Thôi",
    });
  });
  it("gợi ý không có khoản khác thì ẩn nút khoản khác", () => {
    const bill = billItem({
      kind: "upcoming",
      dueDate: "2026-12-20",
      daysUntilDue: 8,
    }).bill;
    expect(
      billSuggestionDisplay({
        transactionId: "tx",
        jarId: "jar",
        month: "2026-12",
        primary: bill,
        others: [],
      }).otherAction,
    ).toBeNull();
    expect(billSuggestionSavedLine(250_000, "Thiết yếu")).toBe(
      "Đã lưu chi 250.000 · Thiết yếu",
    );
    expect(billMarkPanelTitle("Internet", 300_000)).toBe(
      "Đánh dấu Internet · 300.000",
    );
    expect(billMarkSheetTitle("Internet", 300_000)).toBe("Internet · 300.000");
    expect(billCandidateRowDisplay(candidate, "bill")).toEqual({
      title: "02/12 · Mạng",
      subtitle: "Mạng",
      linkedWarning: null,
      amountText: "300.000",
    });
    expect(BILL_MARK_COPY.monthGroupLabel).toBe("Tháng");
  });
});
