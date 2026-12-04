import { describe, expect, it } from "vitest";
import {
  displayVndInput,
  nextVndInputDigits,
  selectedGoalTerm,
  vndInputDigits,
} from "./jar-goal-form-logic";
import { addMonthsToDate } from "./jar-shared";

const TERM_OPTIONS = [6, 9, 12, 18] as const;

describe("jar-goal-form-logic", () => {
  it("định dạng ô tiền VND, giữ rỗng và chỉ nhận chữ số", () => {
    expect(displayVndInput("")).toBe("");
    expect(displayVndInput("0")).toBe("0");
    expect(displayVndInput("1000000")).toBe("1.000.000");
    expect(vndInputDigits("1tr! 000.000₫")).toBe("1000000");
  });

  it("coi xóa dấu chấm ngăn cách là xóa chữ số ngay trước nó", () => {
    const afterFirstSeparator = nextVndInputDigits("1.000.000", "1000.000");
    expect(afterFirstSeparator).toBe("000000");
    expect(displayVndInput(afterFirstSeparator)).toBe("0");

    const afterSecondSeparator = nextVndInputDigits("1.500.000", "1.500000");
    expect(afterSecondSeparator).toBe("150000");
    expect(displayVndInput(afterSecondSeparator)).toBe("150.000");
  });

  it("giữ cách lọc chữ số khi gõ giữa chuỗi hoặc dán nội dung lạ", () => {
    expect(nextVndInputDigits("1.000.000", "1.050.000")).toBe("1050000");
    expect(nextVndInputDigits("1.000", "1tr! 000.000₫")).toBe("1000000");
    expect(nextVndInputDigits("1.500.000", "1.00")).toBe("100");
  });

  it("chỉ chọn chip khi hạn trùng chính xác ngày của chip", () => {
    const today = "2026-12-02";

    expect(
      selectedGoalTerm(today, addMonthsToDate(today, 9), TERM_OPTIONS),
    ).toBe(9);
    expect(selectedGoalTerm(today, "2027-07-31", TERM_OPTIONS)).toBeNull();
  });

  it("mục tiêu mới giữ chip mặc định và hạn tương ứng", () => {
    const today = "2026-12-02";
    const defaultDeadline = addMonthsToDate(today, 6);

    expect(selectedGoalTerm(today, defaultDeadline, TERM_OPTIONS)).toBe(6);
  });
});
