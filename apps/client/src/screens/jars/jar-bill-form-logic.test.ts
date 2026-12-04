import { describe, expect, it } from "vitest";
import {
  BILL_FORM_COPY,
  billAmountChangeWarning,
  billDeleteDialogCopy,
  billFormLabels,
  validateBillForm,
} from "./jar-bill-form-logic";
import { billItem } from "./jar-bill-status-logic.test";

const state = {
  name: " Internet ",
  amount: "1.250.000",
  dueDay: "31",
  categoryId: null,
  endMonth: "2027-01",
};
const context = {
  jarId: "00000000-0000-4000-8000-000000000001",
  startMonth: "2026-12",
};

describe("validateBillForm", () => {
  it("tiêu đề, nút và gợi ý ngày theo chế độ form", () => {
    expect(billFormLabels(false)).toEqual({
      title: "Thêm khoản cố định",
      save: "Thêm khoản",
      delete: "Xoá khoản",
      dueDayHint: "Tháng ngắn hơn thì là ngày cuối tháng.",
    });
    expect(billFormLabels(true)).toEqual({
      title: "Sửa khoản cố định",
      save: "Lưu",
      delete: "Xoá khoản",
      dueDayHint: "Tháng ngắn hơn thì là ngày cuối tháng.",
    });
    expect(BILL_FORM_COPY.noCategory).toBe("Không chọn");
    expect(billDeleteDialogCopy("Internet").confirmLabel).toBe("Xoá khoản");
  });
  it("lỗi schema nêu đúng trường hũ", () => {
    expect(validateBillForm(state, { ...context, jarId: "sai" })).toEqual({
      ok: false,
      error: "Hũ chứa khoản không hợp lệ.",
    });
  });
  it("chuyển tiền có dấu chấm thành số nguyên và trả input tạo hợp lệ", () => {
    expect(validateBillForm(state, context)).toMatchObject({
      ok: true,
      input: { name: "Internet", amount: 1_250_000, dueDay: 31 },
    });
  });
});

describe("kiểm tra ngày và sửa khoản cố định", () => {
  it("chặn ngày chi sai", () => {
    expect(validateBillForm({ ...state, dueDay: "32" }, context)).toMatchObject(
      { ok: false, error: "Ngày chi phải từ 1 đến 31." },
    );
  });
  it("chặn tháng kết thúc trước tháng bắt đầu", () => {
    expect(
      validateBillForm({ ...state, endMonth: "2026-11" }, context),
    ).toMatchObject({
      ok: false,
      error: "Tháng kết thúc phải từ tháng bắt đầu trở đi.",
    });
  });
  it("trả patch khi sửa khoản", () => {
    const bill = billItem({
      kind: "paid",
      paidAmount: 250_000,
      paidCount: 1,
      lastPaidDate: "2026-12-02",
    }).bill;
    expect(
      validateBillForm(state, { ...context, original: bill }),
    ).toMatchObject({ ok: true, input: { amount: 1_250_000 } });
  });
  it("báo kết quả chi thiếu sau đổi tiền", () => {
    const bill = billItem({
      kind: "paid",
      paidAmount: 250_000,
      paidCount: 1,
      lastPaidDate: "2026-12-02",
    }).bill;
    expect(
      billAmountChangeWarning(
        { ...bill, amount: 250_000 },
        250_000,
        300_000,
        "2026-12",
      ),
    ).toBe(
      "Áp dụng ngay cả tháng 12: đã chi 250.000 → tháng này thành Chi thiếu 50.000",
    );
  });
});
