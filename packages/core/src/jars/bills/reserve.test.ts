import { describe, expect, it } from "vitest";
import { billRemaining, isBillSkipped, jarBillReserve } from "./reserve";
import type { BillMark, BillRule, BillTransaction } from "./types";

const RENT_BILL: BillRule = {
  id: "bill-rent",
  jarId: "jar-essential",
  name: "Tiền nhà",
  amount: 3_000_000,
  dueDay: 5,
  categoryId: "cat-rent",
  startMonth: "2026-01",
  endMonth: null,
  deletedAt: null,
};

function makeTx(overrides: Partial<BillTransaction> = {}): BillTransaction {
  return {
    id: "tx-rent",
    type: "expense",
    amount: 3_000_000,
    date: "2026-12-02",
    categoryId: "cat-rent",
    effectiveJarId: "jar-essential",
    deletedAt: null,
    ...overrides,
  };
}

describe("giữ tiền và còn tiêu được (PRD-07 §3.3, §6 #6 #9 #10)", () => {
  it("khớp ví dụ §3.3: hũ Thiết yếu 6tr, tiền nhà 3tr trước và sau khi ghi chi + đánh dấu", () => {
    const before = jarBillReserve({
      jarId: "jar-essential",
      jarStartDate: "2026-01-01",
      jarBalance: 6_000_000,
      month: "2026-12",
      today: "2026-12-02",
      bills: [RENT_BILL],
      marks: [],
      transactions: [],
    });
    expect(before.reserved).toBe(3_000_000);
    expect(before.available).toBe(3_000_000);

    const after = jarBillReserve({
      jarId: "jar-essential",
      jarStartDate: "2026-01-01",
      jarBalance: 3_000_000,
      month: "2026-12",
      today: "2026-12-02",
      bills: [RENT_BILL],
      marks: [
        {
          id: "m-paid",
          billId: RENT_BILL.id,
          month: "2026-12",
          kind: "paid",
          transactionId: "tx-rent",
          deletedAt: null,
        },
      ],
      transactions: [makeTx({ amount: 3_000_000 })],
    });
    expect(after.reserved).toBe(0);
    expect(after.available).toBe(3_000_000);
  });

  it("chi thiếu 2,5tr cho khoản 3tr thì còn giữ 500k", () => {
    const res = jarBillReserve({
      jarId: "jar-essential",
      jarStartDate: "2026-01-01",
      jarBalance: 3_500_000,
      month: "2026-12",
      today: "2026-12-05",
      bills: [RENT_BILL],
      marks: [
        {
          id: "m-paid",
          billId: RENT_BILL.id,
          month: "2026-12",
          kind: "paid",
          transactionId: "tx-partial",
          deletedAt: null,
        },
      ],
      transactions: [makeTx({ id: "tx-partial", amount: 2_500_000 })],
    });
    expect(res.reserved).toBe(500_000);
    expect(res.available).toBe(3_000_000);
    expect(res.items[0]?.remaining).toBe(500_000);
  });

  it("paid thắng skip khi cùng tồn tại trong một tháng (edge case #9)", () => {
    const marks: BillMark[] = [
      {
        id: "m-paid",
        billId: RENT_BILL.id,
        month: "2026-12",
        kind: "paid",
        transactionId: "tx-partial",
        deletedAt: null,
      },
      {
        id: "m-skip",
        billId: RENT_BILL.id,
        month: "2026-12",
        kind: "skip",
        transactionId: null,
        deletedAt: null,
      },
    ];

    expect(isBillSkipped(RENT_BILL.id, "2026-12", 2_500_000, marks)).toBe(
      false,
    );
    expect(isBillSkipped(RENT_BILL.id, "2026-12", 0, marks)).toBe(true);

    const res = jarBillReserve({
      jarId: "jar-essential",
      jarStartDate: "2026-01-01",
      jarBalance: 4_000_000,
      month: "2026-12",
      today: "2026-12-05",
      bills: [RENT_BILL],
      marks,
      transactions: [makeTx({ id: "tx-partial", amount: 2_500_000 })],
    });
    expect(res.items[0]?.skipped).toBe(false);
    expect(res.reserved).toBe(500_000);
  });

  it("skip có hiệu lực khi chưa chi và làm còn phải chi bằng 0", () => {
    const marks: BillMark[] = [
      {
        id: "m-skip",
        billId: RENT_BILL.id,
        month: "2026-12",
        kind: "skip",
        transactionId: null,
        deletedAt: null,
      },
    ];
    expect(billRemaining(3_000_000, 0, true)).toBe(0);

    const res = jarBillReserve({
      jarId: "jar-essential",
      jarStartDate: "2026-01-01",
      jarBalance: 2_000_000,
      month: "2026-12",
      today: "2026-12-05",
      bills: [RENT_BILL],
      marks,
      transactions: [],
    });
    expect(res.reserved).toBe(0);
    expect(res.available).toBe(2_000_000);
    expect(res.items[0]?.skipped).toBe(true);
  });

  it("cho phép còn tiêu được âm khi số dư nhỏ hơn số đang giữ hoặc hũ âm (edge case #6)", () => {
    const lowBalance = jarBillReserve({
      jarId: "jar-essential",
      jarStartDate: "2026-01-01",
      jarBalance: 1_000_000,
      month: "2026-12",
      today: "2026-12-05",
      bills: [RENT_BILL],
      marks: [],
      transactions: [],
    });
    expect(lowBalance.reserved).toBe(3_000_000);
    expect(lowBalance.available).toBe(-2_000_000);

    const negativeJar = jarBillReserve({
      jarId: "jar-essential",
      jarStartDate: "2026-01-01",
      jarBalance: -500_000,
      month: "2026-12",
      today: "2026-12-05",
      bills: [RENT_BILL],
      marks: [],
      transactions: [],
    });
    expect(negativeJar.available).toBe(-3_500_000);
  });

  it("không giữ tiền cho khoản hết hạn end_month, đã xoá hoặc thuộc hũ khác", () => {
    const expired: BillRule = {
      ...RENT_BILL,
      id: "bill-expired",
      endMonth: "2026-11",
    };
    const deleted: BillRule = {
      ...RENT_BILL,
      id: "bill-deleted",
      deletedAt: "2026-12-01T00:00:00.000Z",
    };
    const otherJar: BillRule = {
      ...RENT_BILL,
      id: "bill-other",
      jarId: "jar-fun",
    };

    const res = jarBillReserve({
      jarId: "jar-essential",
      jarStartDate: "2026-01-01",
      jarBalance: 5_000_000,
      month: "2026-12",
      today: "2026-12-05",
      bills: [expired, deleted, otherJar],
      marks: [],
      transactions: [],
    });
    expect(res.reserved).toBe(0);
    expect(res.available).toBe(5_000_000);
    expect(res.items).toHaveLength(0);
  });

  it("áp ngay mức tiền mới của khoản đã đánh dấu tháng này (edge case #10)", () => {
    const updatedBill: BillRule = { ...RENT_BILL, amount: 100_000 };
    const res = jarBillReserve({
      jarId: "jar-essential",
      jarStartDate: "2026-01-01",
      jarBalance: 1_000_000,
      month: "2026-12",
      today: "2026-12-05",
      bills: [updatedBill],
      marks: [
        {
          id: "m-paid",
          billId: updatedBill.id,
          month: "2026-12",
          kind: "paid",
          transactionId: "tx-app",
          deletedAt: null,
        },
      ],
      transactions: [makeTx({ id: "tx-app", amount: 68_000 })],
    });
    expect(res.reserved).toBe(32_000);
    expect(res.available).toBe(968_000);
  });

  it("giao dịch đã đánh dấu bị xoá mềm thì skip cùng tháng có hiệu lực lại (edge case #2 + #9)", () => {
    const marks: BillMark[] = [
      {
        id: "m-paid",
        billId: RENT_BILL.id,
        month: "2026-12",
        kind: "paid",
        transactionId: "tx-gone",
        deletedAt: null,
      },
      {
        id: "m-skip",
        billId: RENT_BILL.id,
        month: "2026-12",
        kind: "skip",
        transactionId: null,
        deletedAt: null,
      },
    ];
    const res = jarBillReserve({
      jarId: "jar-essential",
      jarStartDate: "2026-01-01",
      jarBalance: 4_000_000,
      month: "2026-12",
      today: "2026-12-05",
      bills: [RENT_BILL],
      marks,
      transactions: [
        makeTx({
          id: "tx-gone",
          amount: 3_000_000,
          deletedAt: "2026-12-04T00:00:00.000Z",
        }),
      ],
    });
    expect(res.items[0]?.skipped).toBe(true);
    expect(res.reserved).toBe(0);
    expect(res.available).toBe(4_000_000);
  });
});
