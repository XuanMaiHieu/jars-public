import { describe, expect, it } from "vitest";
import { responsiveSheetLayout } from "./responsive-sheet-logic";

describe("responsiveSheetLayout", () => {
  it("giữ drawer trước breakpoint desktop", () => {
    expect(responsiveSheetLayout(1023)).toEqual({
      desktop: false,
      maxWidth: undefined,
      maxHeight: "88%",
    });
  });

  it("dùng popup có giới hạn kích thước từ desktop", () => {
    expect(responsiveSheetLayout(1024, "sm")).toEqual({
      desktop: true,
      maxWidth: 480,
      maxHeight: "80%",
    });
    expect(responsiveSheetLayout(2500, "lg").maxWidth).toBe(560);
  });
});
