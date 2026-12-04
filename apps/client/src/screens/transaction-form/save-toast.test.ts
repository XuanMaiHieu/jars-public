import { describe, expect, it, vi } from "vitest";
import type { JarImpactModel } from "../jar-impact/jar-impact-logic";
import { buildSaveToastOptions } from "./save-toast";

const IMPACT: JarImpactModel = {
  jarId: "ht",
  defaultJarId: "ht",
  jarName: "Hưởng thụ",
  jarIcon: "celebration",
  jarColor: "#F7B267",
  before: 820_000,
  after: 620_000,
  isNegativeAfter: false,
  isOverride: false,
  hasAfter: true,
  chipNowText: "còn 820.000",
  afterText: "còn 620.000",
  goalChipText: null,
  showNegNote: false,
  ariaLabel: "Hưởng thụ",
};

describe("save-toast", () => {
  it("shows jar balance after expense save with Xem action", () => {
    const onViewJar = vi.fn();
    const res = buildSaveToastOptions({
      isEdit: false,
      jarImpact: IMPACT,
      staleNotice: null,
      onViewJar,
    });
    expect(typeof res).toBe("object");
    if (typeof res === "object") {
      expect(res.message).toBe("Đã thêm · Hưởng thụ còn 620.000");
      expect(res.actionLabel).toBe("Xem");
      res.onAction?.();
      expect(onViewJar).toHaveBeenCalledWith("ht");
    }
  });

  it("nối thêm thông báo đánh dấu khoản cố định khi có billNotice", () => {
    const res = buildSaveToastOptions({
      isEdit: false,
      jarImpact: IMPACT,
      staleNotice: null,
      billNotice: "Đánh dấu Tiền nhà",
      onViewJar: vi.fn(),
    });
    expect(typeof res === "object" && res.message).toBe(
      "Đã thêm · Hưởng thụ còn 620.000 · Đánh dấu Tiền nhà",
    );
  });

  it("falls back to plain message when no jar impact", () => {
    expect(
      buildSaveToastOptions({
        isEdit: true,
        jarImpact: null,
        staleNotice: null,
        onViewJar: vi.fn(),
      }),
    ).toBe("Đã lưu");
    expect(
      buildSaveToastOptions({
        isEdit: false,
        jarImpact: null,
        staleNotice: "Chốt số dư cũ hơn",
        onViewJar: vi.fn(),
      }),
    ).toBe("Đã lưu. Chốt số dư cũ hơn");
  });
});
