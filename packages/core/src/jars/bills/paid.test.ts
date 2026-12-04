import { describe, expect, it } from "vitest";
import { computeBillPaid, isBillTransactionEligible } from "./paid";
import type { BillMark, BillRule, BillTransaction } from "./types";

const BILL: Pick<BillRule, "id" | "jarId"> = {
  id: "bill-rent",
  jarId: "jar-essential",
};

function makeTx(overrides: Partial<BillTransaction> = {}): BillTransaction {
  return {
    id: "tx-1",
    type: "expense",
    amount: 3_000_000,
    date: "2026-12-02",
    categoryId: "cat-rent",
    effectiveJarId: "jar-essential",
    deletedAt: null,
    ...overrides,
  };
}

function makePaidMark(
  txId: string,
  overrides: Partial<BillMark> = {},
): BillMark {
  return {
    id: `mark-${txId}`,
    billId: BILL.id,
    month: "2026-12",
    kind: "paid",
    transactionId: txId,
    deletedAt: null,
    ...overrides,
  };
}

describe("tính đã chi(b, M) (PRD-07 §3.3, §6 #1 #2 #3)", () => {
  it("cộng dồn nhiều giao dịch paid hợp lệ và lấy ngày chi muộn nhất (edge case #3)", () => {
    const txs = [
      makeTx({ id: "tx-a", amount: 1_500_000, date: "2026-12-02" }),
      makeTx({ id: "tx-b", amount: 1_500_000, date: "2026-12-15" }),
    ];
    const marks = [makePaidMark("tx-a"), makePaidMark("tx-b")];

    const summary = computeBillPaid(
      BILL,
      "2026-12",
      "2026-11-01",
      "2026-12-20",
      marks,
      txs,
    );

    expect(summary).toEqual({
      paidAmount: 3_000_000,
      paidCount: 2,
      lastPaidDate: "2026-12-15",
      invalidMarkCount: 0,
    });
  });

  it("tính lại theo số tiền mới khi giao dịch đã đánh dấu bị sửa số tiền (edge case #1)", () => {
    const marks = [makePaidMark("tx-1")];
    const before = computeBillPaid(
      BILL,
      "2026-12",
      "2026-11-01",
      "2026-12-20",
      marks,
      [makeTx({ amount: 3_000_000 })],
    );
    const after = computeBillPaid(
      BILL,
      "2026-12",
      "2026-11-01",
      "2026-12-20",
      marks,
      [makeTx({ amount: 2_500_000 })],
    );

    expect(before.paidAmount).toBe(3_000_000);
    expect(after.paidAmount).toBe(2_500_000);
  });

  it("không tính giao dịch bị xoá mềm, đổi hũ, ngày tương lai, trước start_date hoặc loại thu (edge case #2)", () => {
    const txs = [
      makeTx({ id: "tx-deleted", deletedAt: "2026-12-05T00:00:00.000Z" }),
      makeTx({ id: "tx-other-jar", effectiveJarId: "jar-fun" }),
      makeTx({ id: "tx-future", date: "2026-12-25" }),
      makeTx({ id: "tx-before-start", date: "2026-10-31" }),
      makeTx({ id: "tx-income", type: "income" }),
    ];
    const marks = txs.map((tx) => makePaidMark(tx.id));

    for (const tx of txs) {
      expect(
        isBillTransactionEligible(tx, BILL.jarId, "2026-11-01", "2026-12-20"),
      ).toBe(false);
    }

    const summary = computeBillPaid(
      BILL,
      "2026-12",
      "2026-11-01",
      "2026-12-20",
      marks,
      txs,
    );

    expect(summary).toEqual({
      paidAmount: 0,
      paidCount: 0,
      lastPaidDate: null,
      invalidMarkCount: 5,
    });
  });

  it("bỏ qua mark đã xoá mềm, mark khác tháng, khác khoản hoặc loại skip", () => {
    const txs = [makeTx({ id: "tx-1", amount: 3_000_000 })];
    const marks: BillMark[] = [
      makePaidMark("tx-1", { deletedAt: "2026-12-03T00:00:00.000Z" }),
      makePaidMark("tx-1", { id: "m-prev", month: "2026-11" }),
      makePaidMark("tx-1", { id: "m-other-bill", billId: "bill-other" }),
      {
        id: "m-skip",
        billId: BILL.id,
        month: "2026-12",
        kind: "skip",
        transactionId: null,
        deletedAt: null,
      },
    ];

    const summary = computeBillPaid(
      BILL,
      "2026-12",
      "2026-11-01",
      "2026-12-20",
      marks,
      txs,
    );

    expect(summary).toEqual({
      paidAmount: 0,
      paidCount: 0,
      lastPaidDate: null,
      invalidMarkCount: 0,
    });
  });
});
