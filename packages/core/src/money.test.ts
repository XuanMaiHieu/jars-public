import { describe, expect, it } from "vitest";
import { formatVnd, parseVndInput } from "./money";

describe("money helpers", () => {
  describe("formatVnd", () => {
    it("formats positive, zero, and negative amounts with default options", () => {
      expect(formatVnd(28000)).toBe("28.000 ₫");
      expect(formatVnd(0)).toBe("0 ₫");
      expect(formatVnd(-5000000)).toBe("−5.000.000 ₫");
      expect(formatVnd(-5000000).charCodeAt(0)).toBe(0x2212);
    });

    it("supports sign modes: always, never, auto", () => {
      expect(formatVnd(13083000, { sign: "always" })).toBe("+13.083.000 ₫");
      expect(formatVnd(0, { sign: "always" })).toBe("0 ₫");
      expect(formatVnd(-13083000, { sign: "always" })).toBe("−13.083.000 ₫");

      expect(formatVnd(28000, { sign: "never" })).toBe("28.000 ₫");
      expect(formatVnd(-5000000, { sign: "never" })).toBe("5.000.000 ₫");
      expect(formatVnd(0, { sign: "never" })).toBe("0 ₫");
    });

    it("supports symbol option", () => {
      expect(formatVnd(28000, { symbol: false })).toBe("28.000");
      expect(formatVnd(-5000000, { symbol: false })).toBe("−5.000.000");
      expect(formatVnd(13083000, { sign: "always", symbol: false })).toBe(
        "+13.083.000",
      );
    });

    it("handles boundary safe integers", () => {
      expect(formatVnd(Number.MAX_SAFE_INTEGER)).toBe(
        "9.007.199.254.740.991 ₫",
      );
      expect(formatVnd(Number.MIN_SAFE_INTEGER)).toBe(
        "−9.007.199.254.740.991 ₫",
      );
    });

    it("throws RangeError if amount is not a safe integer", () => {
      expect(() => formatVnd(1.5)).toThrow(RangeError);
      expect(() => formatVnd(Number.NaN)).toThrow(RangeError);
      expect(() => formatVnd(Number.POSITIVE_INFINITY)).toThrow(RangeError);
      expect(() => formatVnd(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
      expect(() => formatVnd(Number.MIN_SAFE_INTEGER - 1)).toThrow(RangeError);
    });
  });

  describe("parseVndInput", () => {
    it("parses valid plain and dot-grouped VND strings", () => {
      expect(parseVndInput("28.000")).toBe(28000);
      expect(parseVndInput("28000")).toBe(28000);
      expect(parseVndInput(" 1.234.567 ")).toBe(1234567);
      expect(parseVndInput("000")).toBe(0);
      expect(parseVndInput("0")).toBe(0);
      expect(parseVndInput("9.007.199.254.740.991")).toBe(
        Number.MAX_SAFE_INTEGER,
      );
    });

    it("returns null for empty, letters, decimals, negative, or unsafe integers", () => {
      expect(parseVndInput("")).toBeNull();
      expect(parseVndInput("   ")).toBeNull();
      expect(parseVndInput("abc")).toBeNull();
      expect(parseVndInput("28k")).toBeNull();
      expect(parseVndInput("1,5")).toBeNull();
      expect(parseVndInput("1.5")).toBeNull();
      expect(parseVndInput("-28000")).toBeNull();
      expect(parseVndInput("−28000")).toBeNull();
      expect(parseVndInput("+28000")).toBeNull();
      expect(parseVndInput("9007199254740992")).toBeNull();
      expect(parseVndInput("9.007.199.254.740.992")).toBeNull();
    });
  });
});
