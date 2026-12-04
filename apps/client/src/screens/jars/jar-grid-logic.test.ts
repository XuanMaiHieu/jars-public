import { describe, expect, it } from "vitest";
import {
  jarCardContainerStyle,
  jarDetailPanelWidth,
  jarGridColumns,
  jarGridFillerCount,
} from "./jar-grid-logic";

describe("jarGridColumns", () => {
  it("giữ một cột rộng hết phần nội dung trước tablet", () => {
    expect(jarGridColumns(480)).toBe(1);
    expect(jarCardContainerStyle(767)).toEqual({ width: "100%" });
  });

  it("chia hai cột từ tablet mà không đổi độ rộng hàng lẻ", () => {
    expect(jarGridColumns(768)).toBe(2);
    expect(jarCardContainerStyle(1024)).toEqual({
      width: "48.5%",
      minWidth: 250,
      flexGrow: 1,
    });
  });

  it("thêm một ô đệm khi hai cột và số thẻ lẻ", () => {
    expect(jarGridFillerCount(5, 900)).toBe(1);
    expect(jarGridFillerCount(4, 900)).toBe(0);
    expect(jarGridFillerCount(5, 480)).toBe(0);
  });

  it("tính độ rộng panel chi tiết theo màn hình desktop", () => {
    expect(jarDetailPanelWidth(1024)).toBe(400);
    expect(jarDetailPanelWidth(1280)).toBe(500);
  });
});
