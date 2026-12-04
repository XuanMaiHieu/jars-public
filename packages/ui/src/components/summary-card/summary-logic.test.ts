import { describe, expect, it } from "vitest";
import {
  balanceToneOf,
  clampPercent,
  spentCaption,
  spentPercent,
  syncStatusMeta,
} from "./summary-logic";

describe("spentPercent", () => {
  it("matches the canvas example (Nov 2026 → 6%)", () => {
    expect(spentPercent(147_220_924, 8_829_667)).toBe(6);
  });

  it("rounds to the nearest integer", () => {
    expect(spentPercent(1000, 154)).toBe(15);
    expect(spentPercent(1000, 155)).toBe(16);
  });

  it("clamps at 100 when spending exceeds income", () => {
    expect(spentPercent(1000, 5000)).toBe(100);
  });

  it("treats no spending as 0 and spending without income as 100", () => {
    expect(spentPercent(1000, 0)).toBe(0);
    expect(spentPercent(0, 0)).toBe(0);
    expect(spentPercent(0, 500)).toBe(100);
    expect(spentPercent(-10, 500)).toBe(100);
  });

  it("accepts a negative expense as its magnitude", () => {
    expect(spentPercent(1000, -250)).toBe(25);
  });

  it("returns 0 for non-finite input", () => {
    expect(spentPercent(Number.NaN, 5)).toBe(0);
    expect(spentPercent(100, Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("clampPercent / spentCaption", () => {
  it("clamps into 0..100", () => {
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(140)).toBe(100);
    expect(clampPercent(33.4)).toBe(33);
    expect(clampPercent(Number.NaN)).toBe(0);
  });

  it("builds the caption", () => {
    expect(spentCaption(6)).toBe("Đã chi 6% thu nhập của tháng");
    expect(spentCaption(250)).toBe("Đã chi 100% thu nhập của tháng");
  });
});

describe("syncStatusMeta", () => {
  it("maps every status to a label and dot token", () => {
    expect(syncStatusMeta("synced")).toEqual({
      label: "Đã đồng bộ",
      dot: "ok",
    });
    expect(syncStatusMeta("syncing").dot).toBe("acc");
    expect(syncStatusMeta("error").dot).toBe("err");
    expect(syncStatusMeta("offline").dot).toBe("tx3");
  });
});

describe("balanceToneOf", () => {
  it("âm là err, còn lại là tx", () => {
    expect(balanceToneOf(-1)).toBe("err");
    expect(balanceToneOf(0)).toBe("tx");
    expect(balanceToneOf(5)).toBe("tx");
  });
});
