import { describe, expect, it } from "vitest";
import { colors } from "../../tokens";
import {
  detectOverlayScrollbar,
  FAB_OFFSET,
  FAB_SIZE,
  resolveWebScrollRightPadding,
  SCROLL_END_GAP,
  scrollEndPadding,
  WEB_SCROLLBAR_GUTTER,
  webScrollCss,
} from "./screen-scroll-logic";

describe("scrollEndPadding", () => {
  it("is just the breathing gap when nothing overlays the bottom", () => {
    expect(scrollEndPadding()).toBe(SCROLL_END_GAP);
    expect(scrollEndPadding({ gap: 8 })).toBe(8);
  });

  it("clears the FAB (offset + size) plus the gap", () => {
    expect(scrollEndPadding({ fab: true })).toBe(
      FAB_OFFSET + FAB_SIZE + SCROLL_END_GAP,
    );
    expect(scrollEndPadding({ fab: true, gap: 20 })).toBe(100);
  });

  it("clears the tallest overlay, not the sum", () => {
    expect(scrollEndPadding({ overlay: 120, gap: 0 })).toBe(120);
    expect(scrollEndPadding({ fab: true, overlay: 40, gap: 0 })).toBe(80);
    expect(scrollEndPadding({ fab: true, overlay: 200, gap: 10 })).toBe(210);
  });

  it("ignores invalid numbers", () => {
    expect(scrollEndPadding({ overlay: Number.NaN })).toBe(SCROLL_END_GAP);
    expect(scrollEndPadding({ overlay: -50, gap: -1 })).toBe(SCROLL_END_GAP);
    expect(scrollEndPadding({ gap: Number.POSITIVE_INFINITY })).toBe(
      SCROLL_END_GAP,
    );
  });
});

describe("webScrollCss", () => {
  it("uses the palette border colour on a transparent track", () => {
    expect(webScrollCss(colors.dark).scrollbarColor).toBe(
      `${colors.dark.bd} transparent`,
    );
    expect(webScrollCss(colors.light).scrollbarColor).toBe(
      `${colors.light.bd} transparent`,
    );
  });

  it("is thin and contains overscroll", () => {
    const css = webScrollCss(colors.dark);
    expect(css.scrollbarWidth).toBe("thin");
    expect(css.overscrollBehavior).toBe("contain");
  });
});

describe("detectOverlayScrollbar", () => {
  it("trả true khi thanh cuộn không chiếm chiều rộng (overlay) và false khi có rãnh", () => {
    expect(detectOverlayScrollbar(() => 0)).toBe(true);
    expect(detectOverlayScrollbar(() => 10)).toBe(false);
  });
});

describe("resolveWebScrollRightPadding", () => {
  it("luôn trả undefined trên native hoặc trình duyệt dùng classic scrollbar", () => {
    expect(resolveWebScrollRightPadding(undefined, false)).toBeUndefined();
    expect(
      resolveWebScrollRightPadding({ paddingRight: 0 }, false),
    ).toBeUndefined();
  });

  it("chừa đệm WEB_SCROLLBAR_GUTTER trên web khi chưa đặt padding phải", () => {
    expect(resolveWebScrollRightPadding(undefined, true)).toBe(
      WEB_SCROLLBAR_GUTTER,
    );
    expect(resolveWebScrollRightPadding({}, true)).toBe(WEB_SCROLLBAR_GUTTER);
  });

  it("nâng lên WEB_SCROLLBAR_GUTTER trên web khi padding phải nhỏ hơn ngưỡng", () => {
    expect(resolveWebScrollRightPadding({ paddingRight: 4 }, true)).toBe(
      WEB_SCROLLBAR_GUTTER,
    );
    expect(resolveWebScrollRightPadding({ paddingHorizontal: 8 }, true)).toBe(
      WEB_SCROLLBAR_GUTTER,
    );
  });

  it("giữ nguyên khi đã có padding phải đủ rộng", () => {
    expect(
      resolveWebScrollRightPadding({ paddingRight: 16 }, true),
    ).toBeUndefined();
    expect(
      resolveWebScrollRightPadding({ paddingHorizontal: 20 }, true),
    ).toBeUndefined();
  });
});
