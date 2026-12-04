import { type BillCandidateView, JarsError } from "@jars/core";
import { describe, expect, it, vi } from "vitest";
import {
  billMarkToastMessage,
  executeMarkBillPaid,
  executeSuggestionMarkBill,
  executeUnmarkAllPaid,
  executeUnskipBill,
  resolveBillItemForMonth,
} from "./jar-bill-mark-flow-logic";
import { billItem } from "./jar-bill-status-logic.test";

const candidate: BillCandidateView = {
  transactionId: "tx-1",
  occurredAt: "2026-12-09T09:00:00+07:00",
  date: "2026-12-09",
  amount: 250_000,
  note: "Cước Viettel",
  categoryId: "cat-1",
  categoryName: "Internet",
  sameCategory: true,
  amountDiff: 0,
  daysDiff: 1,
  assignedBillId: null,
  assignedBillName: null,
  assignedMonth: null,
};

describe("luồng đánh dấu khoản cố định", () => {
  it("đánh dấu gặp CONFLICT thì hỏi chuyển và lần xác nhận gửi force: true", async () => {
    const item = billItem({
      kind: "upcoming",
      dueDate: "2026-12-10",
      daysUntilDue: 2,
    });
    const markBillPaid = vi
      .fn()
      .mockRejectedValueOnce(
        new JarsError("CONFLICT", "Giao dịch đang gắn khoản khác", {
          details: {
            existingBillId: "bill-other",
            existingBillName: "Google One",
            existingMonth: "2026-12",
          },
        }),
      )
      .mockResolvedValueOnce({
        id: "mark-1",
        billId: item.bill.id,
        month: "2026-12",
        kind: "paid",
        transactionId: "tx-1",
        updatedAt: "2026-12-09T09:00:00Z",
        deletedAt: null,
        origin: "web",
      });

    const first = await executeMarkBillPaid({
      service: { markBillPaid },
      item,
      candidate,
      currentMonth: "2026-12",
      confirmedTransfer: false,
    });
    expect(first.kind).toBe("conflict");
    if (first.kind === "conflict") {
      expect(first.prompt.question).toBe(
        "Giao dịch này đang gắn cho Google One tháng 12 — chuyển sang Internet?",
      );
      expect(first.prompt.input.force).toBe(true);
      const second = await executeMarkBillPaid({
        service: { markBillPaid },
        item,
        candidate: first.conflictCandidate,
        currentMonth: "2026-12",
        confirmedTransfer: true,
      });
      expect(second.kind).toBe("marked");
    }
    expect(markBillPaid).toHaveBeenNthCalledWith(1, {
      billId: item.bill.id,
      month: "2026-12",
      transactionId: "tx-1",
    });
    expect(markBillPaid).toHaveBeenNthCalledWith(2, {
      billId: item.bill.id,
      month: "2026-12",
      transactionId: "tx-1",
      force: true,
    });
  });

  it("bỏ toàn bộ đánh dấu paid hoặc huỷ skip theo mark sống", async () => {
    const unmarkBill = vi.fn().mockResolvedValue(undefined);
    const paidItem = {
      ...billItem({
        kind: "paid",
        paidAmount: 250_000,
        paidCount: 2,
        lastPaidDate: "2026-12-09",
      }),
      marks: [
        {
          id: "m1",
          billId: "bill",
          month: "2026-12",
          kind: "paid" as const,
          transactionId: "tx1",
          updatedAt: "2026-12-09T00:00:00Z",
          deletedAt: null,
          origin: "web" as const,
        },
        {
          id: "m2",
          billId: "bill",
          month: "2026-12",
          kind: "paid" as const,
          transactionId: "tx2",
          updatedAt: "2026-12-09T00:00:00Z",
          deletedAt: null,
          origin: "web" as const,
        },
      ],
    };
    await executeUnmarkAllPaid({ unmarkBill }, paidItem);
    expect(unmarkBill).toHaveBeenCalledTimes(2);

    const skippedItem = {
      ...billItem({ kind: "skipped" }),
      marks: [
        {
          id: "m-skip",
          billId: "bill",
          month: "2026-12",
          kind: "skip" as const,
          transactionId: null,
          updatedAt: "2026-12-09T00:00:00Z",
          deletedAt: null,
          origin: "web" as const,
        },
      ],
    };
    await executeUnskipBill({ unmarkBill }, skippedItem);
    expect(unmarkBill).toHaveBeenCalledWith("m-skip");
  });

  it("tạo item theo tháng được chọn khi khoản chưa có mark ở tháng trước", () => {
    const cur = billItem({
      kind: "upcoming",
      dueDate: "2026-12-20",
      daysUntilDue: 8,
    });
    const prev = resolveBillItemForMonth([cur], cur.bill, "2026-11");
    expect(prev.month).toBe("2026-11");
    expect(prev.paidAmount).toBe(0);
  });

  it("tạo đúng thông báo toast cho 4 trạng thái đánh dấu/bỏ qua", () => {
    expect(billMarkToastMessage({ kind: "marked", billName: "Internet" })).toBe(
      "Đã đánh dấu chi Internet",
    );
    expect(
      billMarkToastMessage({
        kind: "skipped",
        billName: "Internet",
        month: "2026-12",
      }),
    ).toBe("Đã bỏ qua Internet tháng 12");
    expect(billMarkToastMessage({ kind: "unmarked" })).toBe("Đã bỏ đánh dấu");
    expect(billMarkToastMessage({ kind: "unskipped" })).toBe("Đã huỷ bỏ qua");
  });

  it("gợi ý sau lưu dùng chung executeMarkBillPaid khi gặp CONFLICT rồi force", async () => {
    const bill = billItem({
      kind: "upcoming",
      dueDate: "2026-12-20",
      daysUntilDue: 8,
    }).bill;
    const markBillPaid = vi
      .fn()
      .mockRejectedValueOnce(
        new JarsError("CONFLICT", "conflict", {
          details: {
            existingBillId: "b2",
            existingBillName: "Điện",
            existingMonth: "2026-12",
          },
        }),
      )
      .mockResolvedValueOnce({
        id: "m1",
        billId: bill.id,
        month: "2026-12",
        kind: "paid",
        transactionId: "tx-1",
        updatedAt: "2026-12-09T09:00:00Z",
        deletedAt: null,
        origin: "web",
      });

    const first = await executeSuggestionMarkBill({
      service: { markBillPaid },
      bill,
      month: "2026-12",
      transactionId: "tx-1",
      amount: 300_000,
    });
    expect(first.kind).toBe("conflict");
    if (first.kind === "conflict") {
      const second = await executeSuggestionMarkBill({
        service: { markBillPaid },
        bill,
        month: "2026-12",
        transactionId: "tx-1",
        amount: 300_000,
        conflictCandidate: first.conflictCandidate,
      });
      expect(second.kind).toBe("marked");
    }
  });
});
