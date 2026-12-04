import { describe, expect, it } from "vitest";
import { jarInputSchema, jarPatchSchema } from "./schemas";
import {
  billPaidInputSchema,
  goalCycleSkipInputSchema,
  jarBillInputSchema,
  jarBillPatchSchema,
} from "./schemas.jar-plans";

const JAR = "6f1c2c1e-1d1b-4b7a-9a43-1d1f2a3b4c5d";
const TX = "8a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d";

const bill = (over: Record<string, unknown> = {}) => ({
  jarId: JAR,
  name: "  Tiền nhà ",
  amount: 3_000_000,
  dueDay: 5,
  startMonth: "2026-12",
  ...over,
});

describe("schemas khoản cố định + mục tiêu định kỳ", () => {
  it("khoản cố định hợp lệ: chuẩn hoá tên, mặc định danh mục và tháng kết thúc rỗng", () => {
    const parsed = jarBillInputSchema.parse(bill());
    expect(parsed.name).toBe("Tiền nhà");
    expect(parsed.categoryId).toBeNull();
    expect(parsed.endMonth).toBeNull();
  });

  it("khoản cố định: số tiền > 0 nguyên, ngày chi 1–31, tháng kết thúc không trước tháng bắt đầu", () => {
    expect(jarBillInputSchema.safeParse(bill({ amount: 0 })).success).toBe(
      false,
    );
    expect(jarBillInputSchema.safeParse(bill({ amount: 1.5 })).success).toBe(
      false,
    );
    expect(jarBillInputSchema.safeParse(bill({ dueDay: 0 })).success).toBe(
      false,
    );
    expect(jarBillInputSchema.safeParse(bill({ dueDay: 32 })).success).toBe(
      false,
    );
    expect(
      jarBillInputSchema.safeParse(bill({ endMonth: "2026-11" })).success,
    ).toBe(false);
    expect(
      jarBillInputSchema.safeParse(bill({ endMonth: "2026-12" })).success,
    ).toBe(true);
  });

  it("sửa khoản cố định: mọi trường tuỳ chọn", () => {
    expect(jarBillPatchSchema.parse({})).toEqual({});
    expect(jarBillPatchSchema.safeParse({ dueDay: 40 }).success).toBe(false);
  });

  it("đánh dấu đã chi cần giao dịch và tháng YYYY-MM", () => {
    expect(
      billPaidInputSchema.safeParse({
        billId: JAR,
        month: "2026-12",
        transactionId: TX,
      }).success,
    ).toBe(true);
    expect(
      billPaidInputSchema.safeParse({
        billId: JAR,
        month: "2026-13",
        transactionId: TX,
      }).success,
    ).toBe(false);
  });

  it("bỏ qua kỳ nhận số thứ tự kỳ ≥ 0", () => {
    expect(
      goalCycleSkipInputSchema.safeParse({ jarId: JAR, cycleIndex: 0 }).success,
    ).toBe(true);
    expect(
      goalCycleSkipInputSchema.safeParse({ jarId: JAR, cycleIndex: -1 })
        .success,
    ).toBe(false);
  });

  it("mục tiêu nhận renewMonths 1–36, hũ khác không được có", () => {
    const goal = {
      name: "Bảo hiểm",
      kind: "goal",
      parentId: JAR,
      startDate: "2026-01-01",
      target: 12_000_000,
      deadline: "2026-08-31",
      feedBps: 1000,
    };
    expect(jarInputSchema.parse({ ...goal, renewMonths: 12 }).renewMonths).toBe(
      12,
    );
    expect(jarInputSchema.parse(goal).renewMonths).toBeNull();
    expect(jarInputSchema.safeParse({ ...goal, renewMonths: 37 }).success).toBe(
      false,
    );
    expect(
      jarInputSchema.safeParse({
        name: "Thiết yếu",
        kind: "spend",
        startDate: "2026-01-01",
        renewMonths: 1,
      }).success,
    ).toBe(false);
    expect(jarPatchSchema.safeParse({ renewMonths: 0 }).success).toBe(false);
  });
});
