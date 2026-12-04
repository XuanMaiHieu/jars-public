import type { SearchResult, TransactionListItem } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  flattenSearchPages,
  searchQueryKey,
  searchQueryToParams,
} from "./search-query";

function makeItem(id: string, amount = 50000): TransactionListItem {
  return {
    id,
    occurredAt: "2026-11-15T12:00:00+07:00",
    categoryId: "00000000-0000-4000-8000-000000000001",
    amount,
    note: "phở",
    updatedAt: "2026-11-15T05:00:00.000Z",
    deletedAt: null,
    origin: "web",
    category: {
      name: "Ăn uống",
      type: "expense",
      icon: null,
      color: null,
    },
  };
}

describe("searchQueryToParams", () => {
  it("drops undefined and empty fields", () => {
    expect(
      searchQueryToParams({
        text: "",
        categoryIds: [],
        from: "",
        to: "",
      }),
    ).toEqual({});
    expect(searchQueryToParams({})).toEqual({});
  });

  it("maps fields, keeps zero values, and sorts categoryIds without mutating input", () => {
    const ids = ["c-3", "", "c-1", "c-2"];
    const params = searchQueryToParams({
      text: "bún bò",
      type: "expense",
      categoryIds: ids,
      from: "2026-11-01",
      to: "2026-11-30",
      minAmount: 0,
      maxAmount: 200000,
      limit: 50,
      offset: 0,
    });
    expect(ids).toEqual(["c-3", "", "c-1", "c-2"]);
    expect(params).toEqual({
      text: "bún bò",
      type: "expense",
      cat: "c-1,c-2,c-3",
      from: "2026-11-01",
      to: "2026-11-30",
      min: "0",
      max: "200000",
      limit: "50",
      offset: "0",
    });
  });

  it("omits cat when categoryIds only has empty strings", () => {
    expect(searchQueryToParams({ categoryIds: ["", ""] })).toEqual({});
  });
});

describe("searchQueryKey", () => {
  it("is stable across field order and categoryIds order", () => {
    const a = searchQueryKey({
      text: "phở",
      type: "expense",
      categoryIds: ["id-b", "id-a"],
      minAmount: 10000,
    });
    const b = searchQueryKey({
      minAmount: 10000,
      categoryIds: ["id-a", "id-b"],
      type: "expense",
      text: "phở",
    });
    expect(a).toBe(b);
  });

  it("ignores offset and limit, and treats empty fields like omitted", () => {
    const a = searchQueryKey({ text: "cafe", limit: 50, offset: 0 });
    const b = searchQueryKey({
      text: "cafe",
      limit: 100,
      offset: 150,
      categoryIds: [],
      from: "",
    });
    const c = searchQueryKey({ text: "cafe" });
    expect(a).toBe(b);
    expect(b).toBe(c);
    expect(a).not.toContain("offset");
    expect(a).not.toContain("limit");
  });

  it("distinguishes different queries", () => {
    expect(searchQueryKey({ text: "a" })).not.toBe(
      searchQueryKey({ text: "b" }),
    );
    expect(searchQueryKey({ minAmount: 0 })).not.toBe(searchQueryKey({}));
  });
});

describe("flattenSearchPages", () => {
  it("returns empty defaults for undefined or empty pages", () => {
    expect(flattenSearchPages(undefined)).toEqual({
      items: [],
      total: 0,
      totals: { income: 0, expense: 0 },
    });
    expect(flattenSearchPages([])).toEqual({
      items: [],
      total: 0,
      totals: { income: 0, expense: 0 },
    });
  });

  it("flattens items across pages and preserves overall total and totals", () => {
    const page1: SearchResult = {
      items: [makeItem("1", 30000), makeItem("2", 20000)],
      total: 3,
      totals: { income: 100000, expense: 50000 },
      hasMore: true,
    };
    const page2: SearchResult = {
      items: [makeItem("3", 100000)],
      total: 3,
      totals: { income: 100000, expense: 50000 },
      hasMore: false,
    };
    const flat = flattenSearchPages([page1, page2]);
    expect(flat.items.map((i) => i.id)).toEqual(["1", "2", "3"]);
    expect(flat.total).toBe(3);
    expect(flat.totals).toEqual({ income: 100000, expense: 50000 });
  });
});
