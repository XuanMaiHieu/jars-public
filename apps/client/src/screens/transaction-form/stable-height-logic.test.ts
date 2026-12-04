import { describe, expect, it } from "vitest";
import { nextStableHeight } from "./stable-height-logic";

describe("nextStableHeight", () => {
  it("không focus: theo chiều cao hiện tại (xoay màn, đổi kích thước thật)", () => {
    expect(nextStableHeight(844, 667, false)).toBe(667);
    expect(nextStableHeight(667, 844, false)).toBe(844);
  });
  it("đang focus ô nhập: giữ chiều cao cũ dù bàn phím ảo làm co viewport", () => {
    expect(nextStableHeight(844, 520, true)).toBe(844);
    expect(nextStableHeight(844, 844, true)).toBe(844);
  });
  it("đo lần đầu khi chưa có giá trị cũ thì lấy giá trị hiện tại", () => {
    expect(nextStableHeight(0, 600, true)).toBe(600);
  });
  it("bỏ qua giá trị không hợp lệ", () => {
    expect(nextStableHeight(844, 0, false)).toBe(844);
    expect(nextStableHeight(844, Number.NaN, false)).toBe(844);
  });
});
