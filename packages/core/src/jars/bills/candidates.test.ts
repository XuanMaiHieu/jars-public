import { describe, expect, it } from "vitest";
import { billMatchCandidates, suggestBillForExpense } from "./candidates";
import type { BillMark, BillRule, BillTransaction } from "./types";

const APP_BILL: BillRule = {
  id: "bill-app",
  jarId: "jar-essential",
  name: "App quản lý chi tiêu",
  amount: 68_000,
  dueDay: 27,
  categoryId: "cat-online",
  startMonth: "2026-01",
  endMonth: null,
  deletedAt: null,
};

const GOOGLE_ONE_BILL: BillRule = {
  id: "bill-g1",
  jarId: "jar-essential",
  name: "Google One",
  amount: 135_000,
  dueDay: 5,
  categoryId: "cat-online",
  startMonth: "2026-01",
  endMonth: null,
  deletedAt: null,
};

function makeTx(overrides: Partial<BillTransaction> = {}): BillTransaction {
  return {
    id: "tx-1",
    type: "expense",
    amount: 68_000,
    date: "2026-11-27",
    categoryId: "cat-online",
    effectiveJarId: "jar-essential",
    deletedAt: null,
    ...overrides,
  };
}

describe("ứng viên gợi ý khớp giao dịch (PRD-07 §3.5)", () => {
  it("lọc đúng giao dịch chi của hũ trong tháng M hoặc 7 ngày đầu M+1", () => {
    const txs: BillTransaction[] = [
      makeTx({ id: "tx-before", date: "2026-10-31" }),
      makeTx({ id: "tx-in-month", date: "2026-11-15" }),
      makeTx({ id: "tx-late-ok", date: "2026-12-07" }),
      makeTx({ id: "tx-late-out", date: "2026-12-08" }),
      makeTx({ id: "tx-other-jar", effectiveJarId: "jar-fun" }),
      makeTx({ id: "tx-income", type: "income" }),
      makeTx({ id: "tx-deleted", deletedAt: "2026-11-20T00:00:00.000Z" }),
    ];

    const candidates = billMatchCandidates({
      bill: APP_BILL,
      month: "2026-11",
      jarStartDate: "2026-01-01",
      today: "2026-12-31",
      transactions: txs,
      marks: [],
    });

    expect(candidates.map((c) => c.transactionId)).toEqual([
      "tx-late-ok",
      "tx-in-month",
    ]);
  });

  it("xếp hạng theo cùng danh mục → chênh số tiền nhỏ → gần ngày chi → id", () => {
    const txs: BillTransaction[] = [
      makeTx({
        id: "tx-diff-cat-exact",
        categoryId: "cat-other",
        amount: 68_000,
        date: "2026-11-27",
      }),
      makeTx({
        id: "tx-same-cat-far-amount",
        categoryId: "cat-online",
        amount: 100_000,
        date: "2026-11-27",
      }),
      makeTx({
        id: "tx-same-cat-far-day",
        categoryId: "cat-online",
        amount: 70_000,
        date: "2026-11-20",
      }),
      makeTx({
        id: "tx-same-cat-b",
        categoryId: "cat-online",
        amount: 70_000,
        date: "2026-11-26",
      }),
      makeTx({
        id: "tx-same-cat-a",
        categoryId: "cat-online",
        amount: 70_000,
        date: "2026-11-26",
      }),
    ];

    const candidates = billMatchCandidates({
      bill: APP_BILL,
      month: "2026-11",
      jarStartDate: "2026-01-01",
      today: "2026-12-31",
      transactions: txs,
      marks: [],
    });

    expect(candidates.map((c) => c.transactionId)).toEqual([
      "tx-same-cat-a",
      "tx-same-cat-b",
      "tx-same-cat-far-day",
      "tx-same-cat-far-amount",
      "tx-diff-cat-exact",
    ]);
  });

  it("đánh dấu ứng viên đang gắn khoản khác bằng assignedBillId và loại giao dịch đã gắn chính khoản+tháng này", () => {
    const txs: BillTransaction[] = [
      makeTx({ id: "tx-this-bill", amount: 68_000 }),
      makeTx({ id: "tx-other-bill", amount: 68_000 }),
      makeTx({ id: "tx-free", amount: 69_000 }),
    ];
    const marks: BillMark[] = [
      {
        id: "m-1",
        billId: APP_BILL.id,
        month: "2026-11",
        kind: "paid",
        transactionId: "tx-this-bill",
        deletedAt: null,
      },
      {
        id: "m-2",
        billId: GOOGLE_ONE_BILL.id,
        month: "2026-11",
        kind: "paid",
        transactionId: "tx-other-bill",
        deletedAt: null,
      },
    ];

    const candidates = billMatchCandidates({
      bill: APP_BILL,
      month: "2026-11",
      jarStartDate: "2026-01-01",
      today: "2026-12-31",
      transactions: txs,
      marks,
    });

    expect(candidates).toEqual([
      {
        transactionId: "tx-other-bill",
        sameCategory: true,
        amountDiff: 0,
        daysDiff: 0,
        assignedBillId: GOOGLE_ONE_BILL.id,
        assignedMonth: "2026-11",
      },
      {
        transactionId: "tx-free",
        sameCategory: true,
        amountDiff: 1_000,
        daysDiff: 0,
        assignedBillId: null,
        assignedMonth: null,
      },
    ]);
  });
});

describe("gợi ý khoản cố định sau khi lưu chi (PRD-07 §3.5 #1, §6 #4)", () => {
  it("chọn khoản cùng danh mục chưa chi có chênh số tiền nhỏ nhất kèm danh sách khoản khác (edge case #4)", () => {
    const tx = makeTx({
      id: "tx-new",
      amount: 140_000,
      date: "2026-12-03",
      categoryId: "cat-online",
    });

    const suggestion = suggestBillForExpense({
      transaction: tx,
      month: "2026-12",
      jarStartDate: "2026-01-01",
      today: "2026-12-03",
      bills: [APP_BILL, GOOGLE_ONE_BILL],
      marks: [],
      transactions: [tx],
    });

    expect(suggestion?.primary.id).toBe(GOOGLE_ONE_BILL.id);
    expect(suggestion?.others.map((b) => b.id)).toEqual([APP_BILL.id]);
  });

  it("bỏ qua khoản đã chi, đã bỏ qua hoặc đã hết hạn end_month khi gợi ý", () => {
    const txNew = makeTx({
      id: "tx-new",
      amount: 68_000,
      date: "2026-12-10",
      categoryId: "cat-online",
    });
    const txOld = makeTx({
      id: "tx-old",
      amount: 68_000,
      date: "2026-12-02",
      categoryId: "cat-online",
    });
    const expiredBill: BillRule = {
      ...APP_BILL,
      id: "bill-expired",
      endMonth: "2026-11",
    };

    const suggestion = suggestBillForExpense({
      transaction: txNew,
      month: "2026-12",
      jarStartDate: "2026-01-01",
      today: "2026-12-10",
      bills: [APP_BILL, GOOGLE_ONE_BILL, expiredBill],
      marks: [
        {
          id: "m-paid",
          billId: APP_BILL.id,
          month: "2026-12",
          kind: "paid",
          transactionId: txOld.id,
          deletedAt: null,
        },
        {
          id: "m-skip",
          billId: GOOGLE_ONE_BILL.id,
          month: "2026-12",
          kind: "skip",
          transactionId: null,
          deletedAt: null,
        },
      ],
      transactions: [txOld, txNew],
    });

    expect(suggestion).toBeNull();
  });

  it("không gợi ý cho giao dịch ngày tương lai", () => {
    const futureTx = makeTx({
      id: "tx-future",
      amount: 68_000,
      date: "2026-12-25",
      categoryId: "cat-online",
    });

    const suggestion = suggestBillForExpense({
      transaction: futureTx,
      month: "2026-12",
      jarStartDate: "2026-01-01",
      today: "2026-12-10",
      bills: [APP_BILL],
      marks: [],
      transactions: [futureTx],
    });

    expect(suggestion).toBeNull();
  });

  it("vẫn gợi ý khoản mới chi thiếu (tiền nhà chuyển 2 lần, edge case #3), không gợi ý khoản đã chi đủ", () => {
    const rent: BillRule = {
      ...APP_BILL,
      id: "bill-rent",
      name: "Tiền nhà",
      amount: 3_000_000,
      dueDay: 5,
      categoryId: "cat-rent",
    };
    const first = makeTx({
      id: "tx-1",
      amount: 1_500_000,
      date: "2026-12-02",
      categoryId: "cat-rent",
    });
    const second = makeTx({
      id: "tx-2",
      amount: 1_500_000,
      date: "2026-12-04",
      categoryId: "cat-rent",
    });
    const paidFirst: BillMark = {
      id: "m-1",
      billId: rent.id,
      month: "2026-12",
      kind: "paid",
      transactionId: first.id,
      deletedAt: null,
    };
    const base = {
      month: "2026-12",
      jarStartDate: "2026-01-01",
      today: "2026-12-04",
      bills: [rent],
      transactions: [first, second],
    };

    expect(
      suggestBillForExpense({
        ...base,
        transaction: second,
        marks: [paidFirst],
      })?.primary.id,
    ).toBe(rent.id);

    const third = makeTx({
      id: "tx-3",
      amount: 100_000,
      date: "2026-12-04",
      categoryId: "cat-rent",
    });
    const paidSecond: BillMark = {
      ...paidFirst,
      id: "m-2",
      transactionId: second.id,
    };
    expect(
      suggestBillForExpense({
        ...base,
        transactions: [first, second, third],
        transaction: third,
        marks: [paidFirst, paidSecond],
      }),
    ).toBeNull();
  });

  it("ứng viên loại giao dịch trước ngày bắt đầu hũ và giao dịch tương lai", () => {
    const txs = [
      makeTx({ id: "tx-before-start", date: "2026-11-02" }),
      makeTx({ id: "tx-ok", date: "2026-11-10" }),
      makeTx({ id: "tx-future", date: "2026-11-25" }),
    ];
    const ids = billMatchCandidates({
      bill: APP_BILL,
      month: "2026-11",
      jarStartDate: "2026-11-05",
      today: "2026-11-20",
      transactions: txs,
      marks: [],
    }).map((c) => c.transactionId);
    expect(ids).toEqual(["tx-ok"]);
  });
});
