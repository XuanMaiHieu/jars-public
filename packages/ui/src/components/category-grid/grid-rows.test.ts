import { describe, expect, it } from "vitest";
import { toGridRows } from "./grid-rows";

describe("toGridRows", () => {
  it("splits into rows of N and pads the last row with null", () => {
    expect(toGridRows([1, 2, 3, 4, 5, 6], 4)).toEqual([
      [1, 2, 3, 4],
      [5, 6, null, null],
    ]);
  });

  it("returns no rows for an empty list", () => {
    expect(toGridRows([], 4)).toEqual([]);
  });

  it("does not pad full rows", () => {
    expect(toGridRows([1, 2, 3, 4], 4)).toEqual([[1, 2, 3, 4]]);
  });

  it("rejects invalid column counts", () => {
    expect(() => toGridRows([1], 0)).toThrow(RangeError);
    expect(() => toGridRows([1], 2.5)).toThrow(RangeError);
  });
});
