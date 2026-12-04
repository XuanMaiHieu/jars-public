import { describe, expect, it } from "vitest";
import {
  foldVn,
  highlightRanges,
  matchesText,
  parseAmountToken,
  tokenizeSearch,
} from "./text";

describe("search text helpers", () => {
  it.each([
    ["50k", [50_000]],
    ["50K", [50_000]],
    ["1tr", [1_000_000]],
    ["1m", [1_000_000]],
    ["1t", [1_000_000]],
    ["1tr5", [1_500_000]],
    ["1.5tr", [1_500_000]],
    ["1,5tr", [1_500_000]],
    ["120.000", [120_000]],
    ["120,000", [120_000]],
    ["120000", [120_000]],
    ["50", [50, 50_000]],
    ["abc", []],
    ["5x", []],
    ["", []],
    ["1.25tr", [1_250_000]],
    ["4.35tr", [4_350_000]],
    ["0.7tr", [700_000]],
    ["1.1tr", [1_100_000]],
    ["1.2345tr", [1_234_500]],
    ["1.23456tr", [1_234_560]],
    ["1.2345678tr", []],
  ])("parses %s", (input, output) =>
    expect(parseAmountToken(input)).toEqual(output),
  );

  it("folds Vietnamese accents and đ, including decomposed input", () => {
    expect(foldVn("Bún Bò Huế ĐẶC")).toBe("bun bo hue dac");
    expect(foldVn("a\u0301")).toBe("a");
    expect(tokenizeSearch("  BÚN   bò ")).toEqual(["bun", "bo"]);
  });

  it.each(["x\u0301y", "각", "İ", "😀", "Tiếng Việt NFD"])(
    "preserves NFC UTF-16 length for %s",
    (input) => expect(foldVn(input).length).toBe(input.normalize("NFC").length),
  );

  it("requires all tokens and allows shorthand amount matching", () => {
    expect(
      matchesText({ note: "Bún bò", categoryName: "Ăn uống", amount: 50_000 }, [
        "bun",
        "uong",
      ]),
    ).toBe(true);
    expect(
      matchesText({ note: "Bún", categoryName: "Ăn uống", amount: 50_000 }, [
        "bun",
        "khong",
      ]),
    ).toBe(false);
    expect(
      matchesText({ note: null, categoryName: "Khác", amount: 50_000 }, ["50"]),
    ).toBe(true);
  });

  it("returns merged ranges on NFC text", () => {
    expect(highlightRanges("Bún bò", "bun bo")).toEqual([
      { start: 0, end: 3 },
      { start: 4, end: 6 },
    ]);
  });

  it("highlights NFD input, merges overlaps, and returns no ranges for empty text", () => {
    expect(highlightRanges("a\u0301bc", "abc")).toEqual([{ start: 0, end: 3 }]);
    expect(highlightRanges("abcdef", "bcd cde")).toEqual([
      { start: 1, end: 5 },
    ]);
    expect(highlightRanges("", "abc")).toEqual([]);
  });
});
