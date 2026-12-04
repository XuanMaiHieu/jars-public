import type { JarBill, JarBillMark, JarView } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  buildTransactionBillModel,
  isBillDateEligible,
  planBillMarkAction,
  resolveAutoFillAmount,
} from "./transaction-bill-logic";

const JAR_ID = "jar-ty";
const CAT_RENT = "cat-rent";
const CAT_SUB = "cat-sub";
const CAT_FOOD = "cat-food";

function makeBill(overrides: Partial<JarBill> = {}): JarBill {
  return {
    id: "bill-rent",
    jarId: JAR_ID,
    name: "Tiền nhà",
    amount: 3_000_000,
    dueDay: 5,
    categoryId: CAT_RENT,
    startMonth: "2026-09",
    endMonth: null,
    sortOrder: 0,
    updatedAt: "2026-12-01T00:00:00Z",
    deletedAt: null,
    origin: "web",
    ...overrides,
  };
}

function makeSpendJar(overrides: Partial<JarView> = {}): JarView {
  const rent = makeBill();
  return {
    id: JAR_ID,
    name: "Thiết yếu",
    kind: "spend",
    status: "active",
    icon: "home",
    color: "#67D4F0",
    parentId: null,
    startDate: "2026-09-01",
    target: null,
    deadline: null,
    feedBps: null,
    feedMonthly: null,
    renewMonths: null,
    cycleStart: null,
    sortOrder: 0,
    balance: 5_827_000,
    monthIn: 0,
    monthSpent: 0,
    monthOut: 0,
    loanNet: 0,
    investNet: 0,
    children: [],
    updatedAt: "2026-12-01T00:00:00Z",
    deletedAt: null,
    origin: "web",
    progress: null,
    bills: {
      month: "2026-12",
      reserved: 3_000_000,
      available: 2_827_000,
      items: [
        {
          bill: rent,
          month: "2026-12",
          isPreviousMonth: false,
          dueDate: "2026-12-05",
          paidAmount: 0,
          paidCount: 0,
          lastPaidDate: null,
          invalidMarkCount: 0,
          skipped: false,
          remaining: 3_000_000,
          status: {
            kind: "upcoming",
            dueDate: "2026-12-05",
            daysUntilDue: 2,
          },
          marks: [],
        },
      ],
    },
    ...overrides,
  };
}

describe("transaction-bill-logic", () => {
  it("ẩn khối khoản cố định khi giao dịch là Thu hoặc chưa chọn danh mục", () => {
    const jar = makeSpendJar();
    const base = {
      categoryId: CAT_RENT,
      occurredAt: "2026-12-03T19:00:00+07:00",
      todayVn: "2026-12-03",
      liveAmount: 0,
      jar,
      allJarBills: [makeBill()],
      activeMonth: "2026-12",
      selection: null,
      existingMark: null,
    };
    expect(buildTransactionBillModel({ ...base, type: "income" })).toBeNull();
    expect(
      buildTransactionBillModel({ ...base, type: "expense", categoryId: null }),
    ).toBeNull();
  });

  it("ẩn khối khoản cố định khi hũ không phải spend hoặc chưa có khoản nào", () => {
    const goalJar = makeSpendJar({ kind: "goal", bills: null });
    expect(
      buildTransactionBillModel({
        type: "expense",
        categoryId: CAT_RENT,
        occurredAt: "2026-12-03T19:00:00+07:00",
        todayVn: "2026-12-03",
        liveAmount: 0,
        jar: goalJar,
        allJarBills: [],
        activeMonth: "2026-12",
        selection: null,
        existingMark: null,
      }),
    ).toBeNull();

    const emptySpend = makeSpendJar({ bills: null });
    expect(
      buildTransactionBillModel({
        type: "expense",
        categoryId: CAT_RENT,
        occurredAt: "2026-12-03T19:00:00+07:00",
        todayVn: "2026-12-03",
        liveAmount: 0,
        jar: emptySpend,
        allJarBills: [],
        activeMonth: "2026-12",
        selection: null,
        existingMark: null,
      }),
    ).toBeNull();
  });

  it("ẩn khối khi ngày giao dịch là tương lai hoặc trước startDate của hũ", () => {
    expect(
      isBillDateEligible(
        "2026-12-04T09:00:00+07:00",
        "2026-09-01",
        "2026-12-03",
      ),
    ).toBe(false);
    expect(
      isBillDateEligible(
        "2026-08-31T09:00:00+07:00",
        "2026-09-01",
        "2026-12-03",
      ),
    ).toBe(false);
    expect(
      isBillDateEligible(
        "2026-12-03T09:00:00+07:00",
        "2026-09-01",
        "2026-12-03",
      ),
    ).toBe(true);
  });

  it("trả singleQuickOption khi có đúng 1 khoản cùng danh mục và mặc định chưa chọn", () => {
    const model = buildTransactionBillModel({
      type: "expense",
      categoryId: CAT_RENT,
      occurredAt: "2026-12-03T19:00:00+07:00",
      todayVn: "2026-12-03",
      liveAmount: 0,
      jar: makeSpendJar(),
      allJarBills: [makeBill()],
      activeMonth: "2026-12",
      selection: null,
      existingMark: null,
    });
    expect(model?.selectedOption).toBeNull();
    expect(model?.singleQuickOption?.billId).toBe("bill-rent");
  });

  it("tự điền số tiền còn phải chi khi ô số tiền đang bằng 0 và giữ nguyên nếu đã nhập", () => {
    expect(resolveAutoFillAmount(0, { fillAmount: 3_000_000 })).toBe(3_000_000);
    expect(
      resolveAutoFillAmount(2_500_000, { fillAmount: 3_000_000 }),
    ).toBeNull();
  });

  it("tính đúng preview Đủ / Chi thiếu / Chi dư khi sửa giao dịch đang gắn khoản tháng hiện tại", () => {
    const rent = makeBill();
    const jar = makeSpendJar();
    const firstItem = jar.bills?.items[0];
    if (firstItem) {
      firstItem.paidAmount = 3_000_000;
      firstItem.remaining = 0;
    }
    const existingMark: JarBillMark = {
      id: "mark-1",
      billId: rent.id,
      month: "2026-12",
      kind: "paid",
      transactionId: "tx-1",
      updatedAt: "2026-12-03T10:00:00Z",
      deletedAt: null,
      origin: "web",
    };

    const enough = buildTransactionBillModel({
      type: "expense",
      categoryId: CAT_RENT,
      occurredAt: "2026-12-03T19:00:00+07:00",
      todayVn: "2026-12-03",
      liveAmount: 3_000_000,
      jar,
      allJarBills: [rent],
      activeMonth: "2026-12",
      selection: { billId: rent.id, month: "2026-12" },
      existingMark,
      originalAmount: 3_000_000,
    });
    expect(enough?.previewText).toBe("Đủ khoản 3.000.000");

    const short = buildTransactionBillModel({
      type: "expense",
      categoryId: CAT_RENT,
      occurredAt: "2026-12-03T19:00:00+07:00",
      todayVn: "2026-12-03",
      liveAmount: 2_500_000,
      jar,
      allJarBills: [rent],
      activeMonth: "2026-12",
      selection: { billId: rent.id, month: "2026-12" },
      existingMark,
      originalAmount: 3_000_000,
    });
    expect(short?.previewText).toBe("Chi thiếu 500.000");
  });

  it("hỗ trợ sửa giao dịch ở tháng cũ (Hướng B) và giữ đúng khoản đang gắn", () => {
    const rent = makeBill();
    const existingMark: JarBillMark = {
      id: "mark-old",
      billId: rent.id,
      month: "2026-10",
      kind: "paid",
      transactionId: "tx-old",
      updatedAt: "2026-10-05T10:00:00Z",
      deletedAt: null,
      origin: "web",
    };
    const model = buildTransactionBillModel({
      type: "expense",
      categoryId: CAT_FOOD,
      occurredAt: "2026-10-05T10:00:00+07:00",
      todayVn: "2026-12-03",
      liveAmount: 3_000_000,
      jar: makeSpendJar(),
      allJarBills: [
        rent,
        makeBill({
          id: "bill-sub",
          name: "Google One",
          amount: 135_000,
          categoryId: CAT_SUB,
        }),
      ],
      activeMonth: "2026-10",
      selection: { billId: rent.id, month: "2026-10" },
      existingMark,
      originalAmount: 3_000_000,
    });
    expect(model?.isOldMonth).toBe(true);
    expect(model?.selectedOption?.billId).toBe("bill-rent");
    expect(model?.previewText).toBe("3.000.000 · Đang gắn");
  });

  it("planBillMarkAction xử lý đủ các nhánh giữ nguyên, thêm mới, đổi khoản (force), bỏ tích và không hợp lệ", () => {
    const mark: JarBillMark = {
      id: "m1",
      billId: "b1",
      month: "2026-12",
      kind: "paid",
      transactionId: "tx1",
      updatedAt: "2026-12-03T00:00:00Z",
      deletedAt: null,
      origin: "web",
    };

    expect(
      planBillMarkAction({
        existingMark: mark,
        selection: { billId: "b1", month: "2026-12" },
        isEligible: true,
      }),
    ).toEqual({ kind: "none" });

    expect(
      planBillMarkAction({
        existingMark: null,
        selection: { billId: "b1", month: "2026-12" },
        isEligible: true,
      }),
    ).toEqual({ kind: "mark", billId: "b1", month: "2026-12", force: false });

    expect(
      planBillMarkAction({
        existingMark: mark,
        selection: { billId: "b2", month: "2026-12" },
        isEligible: true,
      }),
    ).toEqual({ kind: "mark", billId: "b2", month: "2026-12", force: true });

    expect(
      planBillMarkAction({
        existingMark: mark,
        selection: null,
        isEligible: true,
      }),
    ).toEqual({ kind: "unmark", markId: "m1" });

    expect(
      planBillMarkAction({
        existingMark: mark,
        selection: { billId: "b1", month: "2026-12" },
        isEligible: false,
      }),
    ).toEqual({ kind: "unmark", markId: "m1" });
  });
});
