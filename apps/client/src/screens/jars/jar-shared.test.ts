import { describe, expect, it } from "vitest";
import {
  addMonthsToDate,
  bpsToPercentText,
  cardJarAmountSize,
  formatMonthYear,
  heroJarAmountSize,
  parseDmy,
  percentInputToBps,
  resolveJarVisual,
  roundK,
  shortVnd,
  signedVnd,
  tint,
  toDmy,
  vnd,
} from "./jar-shared";

describe("jar-shared", () => {
  it("formats VND amounts cleanly", () => {
    expect(vnd(1_400_000)).toBe("1.400.000");
    expect(vnd(-185_000)).toBe("−185.000");
    expect(signedVnd(1_400_000)).toBe("+1.400.000");
    expect(signedVnd(-45_000)).toBe("−45.000");
    expect(roundK(12_600)).toBe(13_000);
  });

  it("formats shortVnd according to V2Hu spec", () => {
    expect(shortVnd(0)).toBe("0");
    expect(shortVnd(45_000)).toBe("45k");
    expect(shortVnd(900_000)).toBe("0,9tr");
    expect(shortVnd(1_400_000)).toBe("1,4tr");
    expect(shortVnd(4_683_000)).toBe("4,68tr");
    expect(shortVnd(-185_000)).toBe("−0,19tr");
    expect(shortVnd(-1_850_000)).toBe("−1,85tr");
  });

  it("converts basis points and percent strings", () => {
    expect(bpsToPercentText(4300)).toBe("43%");
    expect(bpsToPercentText(1250)).toBe("12,5%");
    expect(percentInputToBps("12,5")).toBe(1250);
    expect(percentInputToBps("100")).toBe(10_000);
    expect(percentInputToBps("101")).toBeNull();
    expect(percentInputToBps("")).toBeNull();
  });

  it("parses and formats dates without drifting", () => {
    expect(toDmy("2026-11-30")).toBe("30/11/2026");
    expect(formatMonthYear("2027-11-20")).toBe("11/2027");
    expect(parseDmy("30/11/2026")).toBe("2026-11-30");
    expect(parseDmy("31/02/2026")).toBeNull();
    expect(addMonthsToDate("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonthsToDate("2027-02-20", 9)).toBe("2027-11-20");
  });

  it("tints hex colors and resolves fallback visuals", () => {
    expect(tint("#F7B267", 0.5)).toBe("#F7B26780");
    expect(
      resolveJarVisual(
        { name: "Tăng trưởng", kind: "saving", icon: null, color: null },
        "#CCCCCC",
      ),
    ).toEqual({ icon: "potted_plant", color: "#5ED39A" });
    expect(
      resolveJarVisual(
        { name: "Mục tiêu", kind: "goal", icon: null, color: null },
        "#CCCCCC",
      ),
    ).toEqual({ icon: "flag", color: "#CCCCCC" });
  });

  it("scales amount font size down for long numbers without clipping", () => {
    expect(heroJarAmountSize("820.000", 32)).toBe(32);
    expect(heroJarAmountSize("124.080.257", 32)).toBe(32);
    expect(heroJarAmountSize("1.124.080.257", 32)).toBe(28);
    expect(heroJarAmountSize("−12.124.080.257", 32)).toBe(24);
    expect(cardJarAmountSize("40.000.000", 20)).toBe(20);
    expect(cardJarAmountSize("124.080.257", 20)).toBe(20);
    expect(cardJarAmountSize("1.124.080.257", 20)).toBe(18);
  });
});
