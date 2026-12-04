import { describe, expect, it } from "vitest";
import {
  isSearchShortcut,
  isTypingTarget,
  type ShortcutEventLike,
} from "./search-shortcut";

function ev(patch: Partial<ShortcutEventLike>): ShortcutEventLike {
  return {
    key: "",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...patch,
  };
}

describe("isSearchShortcut", () => {
  it("phím / mở tìm kiếm", () => {
    expect(isSearchShortcut(ev({ key: "/" }), { tagName: "DIV" })).toBe(true);
    expect(isSearchShortcut(ev({ key: "/" }), null)).toBe(true);
  });

  it("Ctrl+K và ⌘+K mở tìm kiếm, K trơn thì không", () => {
    expect(isSearchShortcut(ev({ key: "k", ctrlKey: true }), null)).toBe(true);
    expect(isSearchShortcut(ev({ key: "K", metaKey: true }), null)).toBe(true);
    expect(isSearchShortcut(ev({ key: "k" }), null)).toBe(false);
  });

  it("bỏ qua khi đang gõ trong ô nhập", () => {
    for (const tagName of ["INPUT", "textarea", "SELECT"]) {
      expect(isSearchShortcut(ev({ key: "/" }), { tagName })).toBe(false);
      expect(
        isSearchShortcut(ev({ key: "k", ctrlKey: true }), { tagName }),
      ).toBe(false);
    }
    expect(
      isSearchShortcut(ev({ key: "/" }), {
        tagName: "DIV",
        isContentEditable: true,
      }),
    ).toBe(false);
  });

  it("bỏ qua tổ hợp khác và sự kiện đã xử lý", () => {
    expect(isSearchShortcut(ev({ key: "/", ctrlKey: true }), null)).toBe(false);
    expect(isSearchShortcut(ev({ key: "/", altKey: true }), null)).toBe(false);
    expect(
      isSearchShortcut(ev({ key: "k", ctrlKey: true, shiftKey: true }), null),
    ).toBe(false);
    expect(
      isSearchShortcut(ev({ key: "/", defaultPrevented: true }), null),
    ).toBe(false);
    expect(isSearchShortcut(ev({ key: "/", isComposing: true }), null)).toBe(
      false,
    );
    expect(isSearchShortcut(ev({ key: "a" }), null)).toBe(false);
  });
});

describe("isTypingTarget", () => {
  it("null và thẻ thường không phải ô nhập", () => {
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget({ tagName: "BUTTON" })).toBe(false);
  });
});
