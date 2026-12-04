import type { Category, TransactionListItem } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  AMOUNT_PRESETS,
  AMOUNT_RANGE_ERROR,
  amountFieldText,
  buildCategoryGroups,
  CLEAR_FILTERS_PATCH,
  categoryApplyLabel,
  dateOptionHint,
  digitsToAmount,
  groupSearchByDay,
  mergeFilters,
  pruneCategoriesForType,
  searchDayLabel,
  searchSummaryText,
  splitHighlight,
  toggleId,
  validateAmountRange,
  validateDateRange,
} from "./search-logic";
import { EMPTY_FILTERS } from "./search-params";

function item(
  id: string,
  occurredAt: string,
  amount: number,
  type: "income" | "expense",
): TransactionListItem {
  return {
    id,
    occurredAt,
    amount,
    categoryId: `c-${type}`,
    note: null,
    category: { name: type, type, icon: null, color: null },
  } as unknown as TransactionListItem;
}

describe("searchDayLabel", () => {
  it("có thứ viết tắt và năm", () => {
    expect(searchDayLabel("2025-11-17")).toBe("T2, 17/11/2025");
    expect(searchDayLabel("2026-11-15")).toBe("CN, 15/11/2026");
    expect(searchDayLabel("2024-02-29")).toBe("T5, 29/02/2024");
  });
  it("chuỗi sai định dạng trả nguyên", () => {
    expect(searchDayLabel("abc")).toBe("abc");
  });
});

describe("groupSearchByDay", () => {
  const rows = [
    item("a", "2026-11-14T08:56:00+07:00", 28_000, "expense"),
    item("b", "2026-11-12T09:48:00+07:00", 10_000, "expense"),
    item("c", "2026-11-12T08:27:00+07:00", 1_000_000, "income"),
    item("d", "2025-12-31T17:30:00.000Z", 5_000, "expense"),
  ];

  it("nhóm theo ngày VN, giữ thứ tự, nhãn có năm, tổng ngày có dấu", () => {
    const groups = groupSearchByDay(rows);
    // 17:30Z ngày 31/12 = 00:30 ngày 01/01 theo giờ VN
    expect(groups.map((g) => g.key)).toEqual([
      "2026-11-14",
      "2026-11-12",
      "2026-01-01",
    ]);
    expect(groups[0]?.label).toBe("T7, 14/11/2026");
    expect(groups[0]?.totalText).toBe("−28.000");
    expect(groups[1]?.items.map((i) => i.row.id)).toEqual(["b", "c"]);
    expect(groups[1]?.net).toBe(990_000);
    expect(groups[1]?.totalText).toBe("+990.000");
    expect(groups[1]?.items[0]?.time).toBe("09:48");
    expect(groups[1]?.items[0]?.amountText).toBe("−10.000");
  });

  it("rỗng → không nhóm", () => {
    expect(groupSearchByDay([])).toEqual([]);
  });

  it("không đổi mảng đầu vào", () => {
    const copy = [...rows];
    groupSearchByDay(rows);
    expect(rows).toEqual(copy);
  });
});

describe("searchSummaryText", () => {
  it("đủ Chi và Thu", () => {
    expect(searchSummaryText(23, { expense: 1_250_000, income: 500_000 })).toBe(
      "23 giao dịch · Chi −1.250.000 · Thu +500.000",
    );
  });
  it("ẩn vế bằng 0", () => {
    expect(searchSummaryText(23, { expense: 1_250_000, income: 0 })).toBe(
      "23 giao dịch · Chi −1.250.000",
    );
    expect(searchSummaryText(1, { expense: 0, income: 7 })).toBe(
      "1 giao dịch · Thu +7",
    );
    expect(searchSummaryText(0, { expense: 0, income: 0 })).toBe("0 giao dịch");
  });
});

describe("splitHighlight", () => {
  it("chia đoạn khớp không dấu, giữ chữ gốc", () => {
    expect(splitHighlight("Bún bò Huế", "bun bo")).toEqual([
      { text: "Bún", highlight: true },
      { text: " ", highlight: false },
      { text: "bò", highlight: true },
      { text: " Huế", highlight: false },
    ]);
  });
  it("khớp giữa chuỗi và nhiều chỗ", () => {
    expect(splitHighlight("Ăn cơm ăn", "an")).toEqual([
      { text: "Ăn", highlight: true },
      { text: " cơm ", highlight: false },
      { text: "ăn", highlight: true },
    ]);
  });
  it("không khớp / chữ rỗng → một đoạn thường", () => {
    expect(splitHighlight("Cafe", "xyz")).toEqual([
      { text: "Cafe", highlight: false },
    ]);
    expect(splitHighlight("Cafe", "")).toEqual([
      { text: "Cafe", highlight: false },
    ]);
  });
  it("chuỗi rỗng → không đoạn", () => {
    expect(splitHighlight("", "a")).toEqual([]);
  });
  it("ghép lại bằng chuỗi gốc", () => {
    const original = "Đột xuất: Chị A mượn";
    const joined = splitHighlight(original, "dot chi")
      .map((s) => s.text)
      .join("");
    expect(joined).toBe(original.normalize("NFC"));
  });
});

describe("số tiền Từ / Đến", () => {
  it("digitsToAmount", () => {
    expect(digitsToAmount("0")).toBeUndefined();
    expect(digitsToAmount("")).toBeUndefined();
    expect(digitsToAmount("50000")).toBe(50_000);
    expect(digitsToAmount("x")).toBeUndefined();
  });
  it("Từ > Đến báo lỗi, bằng nhau hoặc thiếu một vế thì hợp lệ", () => {
    expect(validateAmountRange(200_000, 50_000)).toBe(AMOUNT_RANGE_ERROR);
    expect(validateAmountRange(50_000, 50_000)).toBeNull();
    expect(validateAmountRange(50_000, undefined)).toBeNull();
    expect(validateAmountRange(undefined, 10)).toBeNull();
    expect(validateAmountRange(undefined, undefined)).toBeNull();
  });
  it("preset hợp lệ và đúng nhãn", () => {
    expect(AMOUNT_PRESETS.map((p) => p.label)).toEqual([
      "Dưới 50k",
      "50k–200k",
      "200k–1tr",
      "Trên 1tr",
    ]);
    for (const p of AMOUNT_PRESETS) {
      expect(validateAmountRange(p.min, p.max)).toBeNull();
    }
  });
  it("amountFieldText", () => {
    expect(amountFieldText(undefined)).toBe("Không giới hạn");
    expect(amountFieldText(50_000)).toContain("50.000");
  });
});

describe("thời gian", () => {
  it("gợi ý khoảng ngày của preset", () => {
    expect(dateOptionHint("all", "2026-11-17")).toBe("");
    expect(dateOptionHint("thisMonth", "2026-11-17")).toBe("01/11 – 17/11");
    expect(dateOptionHint("lastMonth", "2026-11-17")).toBe("01/10 – 31/10");
    expect(dateOptionHint("lastYear", "2026-11-17")).toBe("01/01 – 31/12");
    expect(dateOptionHint("custom", "2026-11-17")).toBe("Chọn Từ / Đến");
  });
  it("Từ > Đến báo lỗi", () => {
    expect(validateDateRange("2026-11-17", "2026-11-01")).not.toBeNull();
    expect(validateDateRange("2026-11-01", "2026-11-01")).toBeNull();
    expect(validateDateRange("2026-11-01", undefined)).toBeNull();
  });
});

describe("danh mục", () => {
  function cat(
    id: string,
    type: "income" | "expense",
    sortOrder: number,
    deletedAt: string | null = null,
  ): Category {
    return {
      id,
      name: id,
      type,
      icon: null,
      color: null,
      sortOrder,
      updatedAt: "",
      deletedAt,
      origin: "web",
    } as Category;
  }
  const cats = [
    cat("an", "expense", 2),
    cat("cafe", "expense", 1),
    cat("luong", "income", 1),
    cat("cu-co-gd", "expense", 0, "2026-01-01T00:00:00Z"),
    cat("cu-rong", "expense", 0, "2026-01-01T00:00:00Z"),
    cat("thu-cu", "income", 0, "2026-01-01T00:00:00Z"),
  ];
  const usage = new Map([["cu-co-gd", 3]]);

  it("chia nhóm Chi/Thu, đã xoá chỉ hiện khi còn giao dịch, xếp sau cùng", () => {
    const groups = buildCategoryGroups(cats, usage, [], "all");
    expect(groups.map((g) => g.label)).toEqual(["Chi", "Thu"]);
    expect(groups[0]?.options.map((o) => o.id)).toEqual([
      "cafe",
      "an",
      "cu-co-gd",
    ]);
    expect(groups[0]?.options[2]?.deleted).toBe(true);
    expect(groups[1]?.options.map((o) => o.id)).toEqual(["luong"]);
  });
  it("danh mục đã xoá đang được chọn vẫn hiện", () => {
    const groups = buildCategoryGroups(cats, usage, ["thu-cu"], "all");
    expect(groups[1]?.options.map((o) => o.id)).toEqual(["luong", "thu-cu"]);
  });
  it("lọc theo Loại thì chỉ còn nhóm tương ứng", () => {
    expect(
      buildCategoryGroups(cats, usage, [], "income").map((g) => g.label),
    ).toEqual(["Thu"]);
    expect(
      buildCategoryGroups(cats, usage, [], "expense").map((g) => g.label),
    ).toEqual(["Chi"]);
  });
  it("nhãn Áp dụng và toggleId", () => {
    expect(categoryApplyLabel(0)).toBe("Áp dụng");
    expect(categoryApplyLabel(2)).toBe("Áp dụng (2 danh mục)");
    expect(toggleId(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleId(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("mergeFilters", () => {
  it("ghi đè trường, undefined thì xoá trường", () => {
    const base = {
      ...EMPTY_FILTERS,
      text: "bun",
      date: "custom" as const,
      from: "2026-11-01",
      minAmount: 5,
    };
    const merged = mergeFilters(base, {
      type: "expense",
      from: undefined,
      minAmount: 7,
    });
    expect(merged).toEqual({
      ...EMPTY_FILTERS,
      text: "bun",
      date: "custom",
      type: "expense",
      minAmount: 7,
    });
    expect("from" in merged).toBe(false);
    expect(base.from).toBe("2026-11-01");
  });

  it("CLEAR_FILTERS_PATCH xoá lọc nhưng giữ chữ", () => {
    const dirty = {
      ...EMPTY_FILTERS,
      text: "an",
      type: "income" as const,
      categoryIds: ["x"],
      date: "thisYear" as const,
      maxAmount: 9,
    };
    expect(mergeFilters(dirty, CLEAR_FILTERS_PATCH)).toEqual({
      ...EMPTY_FILTERS,
      text: "an",
    });
  });
});

describe("pruneCategoriesForType", () => {
  const mk = (id: string, type: "income" | "expense") =>
    ({ id, type }) as unknown as Category;
  const cats = [mk("a", "expense"), mk("b", "income"), mk("c", "expense")];
  it("all giữ nguyên", () => {
    expect(pruneCategoriesForType(["a", "b"], "all", cats)).toEqual(["a", "b"]);
  });
  it("bỏ id khác loại, giữ id không rõ", () => {
    expect(pruneCategoriesForType(["a", "b", "x"], "expense", cats)).toEqual([
      "a",
      "x",
    ]);
    expect(pruneCategoriesForType(["a", "b", "c"], "income", cats)).toEqual([
      "b",
    ]);
  });
});
