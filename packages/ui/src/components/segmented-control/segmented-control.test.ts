import { describe, expect, it } from "vitest";
import { getColors } from "../../tokens";
import { getSegmentBackground, getSegmentTextColor } from "./segmented-logic";

const dark = getColors("dark");
const light = getColors("light");

describe("segmented-logic", () => {
  it("maps selected tone to expense, income, accent, or default text color", () => {
    expect(getSegmentTextColor(true, false, dark, "expense")).toBe(dark.exp);
    expect(getSegmentTextColor(true, false, dark, "income")).toBe(dark.inc);
    expect(getSegmentTextColor(true, false, dark, "accent")).toBe(dark.acc);
    expect(getSegmentTextColor(true, false, dark, "default")).toBe(dark.tx);
    expect(getSegmentTextColor(true, false, light)).toBe(light.tx);
  });

  it("uses muted text for unselected options and tx3 when disabled", () => {
    expect(getSegmentTextColor(false, false, dark, "expense")).toBe(dark.tx2);
    expect(getSegmentTextColor(false, true, dark, "income")).toBe(dark.tx3);
    expect(getSegmentTextColor(true, true, dark, "expense")).toBe(dark.exp);
  });

  it("raises selected option onto surface-1", () => {
    expect(getSegmentBackground(true, dark)).toBe(dark.s1);
    expect(getSegmentBackground(true, light)).toBe(light.s1);
    expect(getSegmentBackground(false, dark)).toBe("transparent");
  });
});
