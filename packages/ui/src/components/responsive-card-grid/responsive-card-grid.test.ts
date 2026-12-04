import { describe, expect, it } from "vitest";
import {
  responsiveCardGridColumns,
  responsiveCardGridFillerCount,
  responsiveCardGridItemStyle,
} from "./responsive-card-grid";

describe("responsiveCardGrid", () => {
  it("giữ thẻ chiếm trọn cột nội dung dưới tablet", () => {
    expect(responsiveCardGridColumns(480)).toBe(1);
    expect(responsiveCardGridItemStyle(480)).toEqual({ width: "100%" });
  });

  it("chia hai cột từ tablet và đệm hàng lẻ", () => {
    expect(responsiveCardGridColumns(768)).toBe(2);
    expect(responsiveCardGridItemStyle(768)).toEqual({
      width: "48.5%",
      minWidth: 250,
      flexGrow: 1,
    });
    expect(responsiveCardGridFillerCount(3, 768)).toBe(1);
    expect(responsiveCardGridFillerCount(4, 768)).toBe(0);
  });
});
