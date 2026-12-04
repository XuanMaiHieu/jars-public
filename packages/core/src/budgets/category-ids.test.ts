import { describe, expect, it } from "vitest";
import { parseCategoryIds } from "./category-ids";

const A = "00000000-0000-4000-8000-000000000001";
const B = "00000000-0000-4000-8000-000000000002";

describe("parseCategoryIds", () => {
  it("keeps valid uuids, dedupes and sorts", () => {
    expect(parseCategoryIds(JSON.stringify([B, A, B]))).toEqual([A, B]);
  });
  it("drops non-uuid / non-string items", () => {
    expect(parseCategoryIds(JSON.stringify([A, "x", 3, null]))).toEqual([A]);
  });
  it("malformed JSON or not an array → []", () => {
    expect(parseCategoryIds("not json")).toEqual([]);
    expect(parseCategoryIds('{"a":1}')).toEqual([]);
    expect(parseCategoryIds("")).toEqual([]);
  });
});
