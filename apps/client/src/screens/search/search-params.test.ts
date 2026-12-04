import { describe, expect, it } from "vitest";
import {
  activeFilterCount,
  chipLabels,
  EMPTY_FILTERS,
  filtersToParams,
  filtersToParamsPatch,
  filtersToQuery,
  paramsToFilters,
  presetRange,
  type SearchFilters,
} from "./search-params";

const TODAY = "2026-11-17";
const CAT_A = "11111111-1111-4111-8111-111111111111";
const CAT_B = "22222222-2222-4222-8222-222222222222";

const names = (id: string) => (id === CAT_A ? "Ăn uống" : undefined);

function filters(patch: Partial<SearchFilters>): SearchFilters {
  return { ...EMPTY_FILTERS, ...patch };
}

describe("filtersToParams", () => {
  it("bộ lọc rỗng → không có tham số", () => {
    expect(filtersToParams(EMPTY_FILTERS)).toEqual({});
  });

  it("ghi đủ các tham số", () => {
    expect(
      filtersToParams(
        filters({
          text: "bún bò",
          type: "expense",
          categoryIds: [CAT_A, CAT_B],
          date: "custom",
          from: "2026-10-12",
          to: "2026-11-17",
          minAmount: 50_000,
          maxAmount: 200_000,
        }),
      ),
    ).toEqual({
      q: "bún bò",
      type: "expense",
      cat: `${CAT_A},${CAT_B}`,
      date: "custom",
      from: "2026-10-12",
      to: "2026-11-17",
      min: "50000",
      max: "200000",
    });
  });

  it("from/to bị bỏ khi date không phải custom", () => {
    expect(
      filtersToParams(
        filters({ date: "thisMonth", from: "2026-10-12", to: "2026-11-17" }),
      ),
    ).toEqual({ date: "thisMonth" });
  });
});

describe("paramsToFilters", () => {
  it("không có tham số → EMPTY_FILTERS", () => {
    expect(paramsToFilters({})).toEqual(EMPTY_FILTERS);
  });

  it("đảo ngược filtersToParams", () => {
    const f = filters({
      text: "điện",
      type: "income",
      categoryIds: [CAT_A],
      date: "custom",
      from: "2026-10-12",
      to: "2026-11-17",
      minAmount: 1,
      maxAmount: 99,
    });
    expect(paramsToFilters(filtersToParams(f))).toEqual(f);
  });

  it("bỏ qua giá trị rác, không ném lỗi", () => {
    expect(
      paramsToFilters({
        type: "xyz",
        cat: ",,a b,<x>,",
        date: "tomorrow",
        from: "2026-02-30",
        to: "abc",
        min: "-5",
        max: "1.5",
      }),
    ).toEqual(EMPTY_FILTERS);
    expect(paramsToFilters({ min: "abc", max: "0" })).toEqual(EMPTY_FILTERS);
    expect(paramsToFilters({ min: "9".repeat(30) })).toEqual(EMPTY_FILTERS);
  });

  it("lấy phần tử đầu khi tham số lặp", () => {
    expect(
      paramsToFilters({ q: ["a", "b"], type: ["expense", "income"] }),
    ).toEqual(filters({ text: "a", type: "expense" }));
  });

  it("cat: tách dấu phẩy, bỏ trùng", () => {
    expect(
      paramsToFilters({ cat: `${CAT_A},${CAT_B},${CAT_A}` }).categoryIds,
    ).toEqual([CAT_A, CAT_B]);
  });

  it("from/to chỉ có hiệu lực khi date=custom", () => {
    expect(paramsToFilters({ from: "2026-10-01", to: "2026-10-31" })).toEqual(
      EMPTY_FILTERS,
    );
    expect(
      paramsToFilters({ date: "custom", from: "2026-10-01", to: "2026-10-31" }),
    ).toEqual(
      filters({ date: "custom", from: "2026-10-01", to: "2026-10-31" }),
    );
  });

  it("custom không có ngày hợp lệ → all; chỉ một đầu hợp lệ thì giữ đầu đó", () => {
    expect(paramsToFilters({ date: "custom" }).date).toBe("all");
    expect(paramsToFilters({ date: "custom", from: "bad" }).date).toBe("all");
    expect(paramsToFilters({ date: "custom", from: "2026-10-01" })).toEqual(
      filters({ date: "custom", from: "2026-10-01" }),
    );
  });

  it("đảo from > to và min > max", () => {
    const f = paramsToFilters({
      date: "custom",
      from: "2026-11-17",
      to: "2026-10-12",
      min: "200",
      max: "50",
    });
    expect(f.from).toBe("2026-10-12");
    expect(f.to).toBe("2026-11-17");
    expect(f.minAmount).toBe(50);
    expect(f.maxAmount).toBe(200);
  });
});

describe("presetRange", () => {
  it("all/custom → rỗng", () => {
    expect(presetRange("all", TODAY)).toEqual({});
    expect(presetRange("custom", TODAY)).toEqual({});
  });

  it("tháng này, tháng trước", () => {
    expect(presetRange("thisMonth", TODAY)).toEqual({
      from: "2026-11-01",
      to: TODAY,
    });
    expect(presetRange("lastMonth", TODAY)).toEqual({
      from: "2026-10-01",
      to: "2026-10-31",
    });
  });

  it("3 tháng gần đây: ngày 1 của tháng cách đây 2 tháng → hôm nay", () => {
    expect(presetRange("last3Months", TODAY)).toEqual({
      from: "2026-09-01",
      to: TODAY,
    });
  });

  it("vắt qua năm", () => {
    expect(presetRange("last3Months", "2026-01-15")).toEqual({
      from: "2025-11-01",
      to: "2026-01-15",
    });
    expect(presetRange("lastMonth", "2026-01-15")).toEqual({
      from: "2025-12-01",
      to: "2025-12-31",
    });
  });

  it("tháng trước sau tháng 2 nhuận", () => {
    expect(presetRange("lastMonth", "2028-03-10")).toEqual({
      from: "2028-02-01",
      to: "2028-02-29",
    });
  });

  it("năm nay, năm ngoái", () => {
    expect(presetRange("thisYear", TODAY)).toEqual({
      from: "2026-01-01",
      to: TODAY,
    });
    expect(presetRange("lastYear", TODAY)).toEqual({
      from: "2025-01-01",
      to: "2025-12-31",
    });
  });
});

describe("filtersToQuery", () => {
  it("bộ lọc rỗng → truy vấn rỗng", () => {
    expect(filtersToQuery(EMPTY_FILTERS, TODAY)).toEqual({});
  });

  it("trim chữ; chữ toàn khoảng trắng bị bỏ", () => {
    expect(filtersToQuery(filters({ text: "  chị A " }), TODAY)).toEqual({
      text: "chị A",
    });
    expect(filtersToQuery(filters({ text: "   " }), TODAY)).toEqual({});
  });

  it("preset đổi thành from/to", () => {
    expect(filtersToQuery(filters({ date: "thisMonth" }), TODAY)).toEqual({
      from: "2026-11-01",
      to: TODAY,
    });
  });

  it("custom dùng from/to của bộ lọc", () => {
    expect(
      filtersToQuery(
        filters({ date: "custom", from: "2026-10-12", to: "2026-11-17" }),
        TODAY,
      ),
    ).toEqual({ from: "2026-10-12", to: "2026-11-17" });
    expect(
      filtersToQuery(filters({ date: "custom", to: "2026-11-17" }), TODAY),
    ).toEqual({ to: "2026-11-17" });
  });

  it("đủ trường", () => {
    expect(
      filtersToQuery(
        filters({
          text: "điện",
          type: "expense",
          categoryIds: [CAT_A],
          date: "lastYear",
          minAmount: 1000,
          maxAmount: 2000,
        }),
        TODAY,
      ),
    ).toEqual({
      text: "điện",
      type: "expense",
      categoryIds: [CAT_A],
      from: "2025-01-01",
      to: "2025-12-31",
      minAmount: 1000,
      maxAmount: 2000,
    });
  });
});

describe("activeFilterCount", () => {
  it("không tính chữ", () => {
    expect(activeFilterCount(filters({ text: "abc" }))).toBe(0);
  });

  it("đếm từng nhóm một lần", () => {
    expect(activeFilterCount(filters({ type: "income" }))).toBe(1);
    expect(activeFilterCount(filters({ categoryIds: [CAT_A, CAT_B] }))).toBe(1);
    expect(activeFilterCount(filters({ minAmount: 1, maxAmount: 2 }))).toBe(1);
    expect(
      activeFilterCount(
        filters({
          type: "expense",
          categoryIds: [CAT_A],
          date: "thisYear",
          maxAmount: 5,
        }),
      ),
    ).toBe(4);
  });
});

describe("chipLabels", () => {
  it("chưa lọc → tên chip", () => {
    expect(chipLabels(EMPTY_FILTERS, names, TODAY)).toEqual({
      type: "Loại",
      date: "Thời gian",
      category: "Danh mục",
      amount: "Số tiền",
    });
  });

  it("Loại", () => {
    expect(chipLabels(filters({ type: "expense" }), names, TODAY).type).toBe(
      "Chi",
    );
    expect(chipLabels(filters({ type: "income" }), names, TODAY).type).toBe(
      "Thu",
    );
  });

  it("Thời gian theo preset", () => {
    const label = (date: SearchFilters["date"]) =>
      chipLabels(filters({ date }), names, TODAY).date;
    expect(label("thisMonth")).toBe("Tháng 11");
    expect(label("lastMonth")).toBe("Tháng 10");
    expect(label("last3Months")).toBe("3 tháng");
    expect(label("thisYear")).toBe("Năm 2026");
    expect(label("lastYear")).toBe("Năm 2025");
  });

  it("tháng trước của tháng 1 là Tháng 12", () => {
    expect(
      chipLabels(filters({ date: "lastMonth" }), names, "2026-01-05").date,
    ).toBe("Tháng 12");
  });

  it("Thời gian tuỳ chọn", () => {
    const label = (patch: Partial<SearchFilters>) =>
      chipLabels(filters({ date: "custom", ...patch }), names, TODAY).date;
    expect(label({ from: "2026-10-12", to: "2026-11-17" })).toBe("12/10–17/11");
    expect(label({ from: "2025-12-30", to: "2026-01-02" })).toBe(
      "30/12/2025–02/01/2026",
    );
    expect(label({ from: "2026-10-12" })).toBe("Từ 12/10");
    expect(label({ to: "2026-11-17" })).toBe("Đến 17/11");
  });

  it("Danh mục", () => {
    const label = (ids: string[]) =>
      chipLabels(filters({ categoryIds: ids }), names, TODAY).category;
    expect(label([CAT_A])).toBe("Ăn uống");
    expect(label([CAT_A, CAT_B, "x"])).toBe("Ăn uống +2");
    expect(label([CAT_B])).toBe("Danh mục đã xoá");
  });

  it("Số tiền", () => {
    const label = (minAmount?: number, maxAmount?: number) =>
      chipLabels(
        {
          ...EMPTY_FILTERS,
          ...(minAmount !== undefined ? { minAmount } : {}),
          ...(maxAmount !== undefined ? { maxAmount } : {}),
        },
        names,
        TODAY,
      ).amount;
    expect(label(50_000, 200_000)).toBe("50k–200k");
    expect(label(50_000)).toBe("≥ 50k");
    expect(label(undefined, 200_000)).toBe("≤ 200k");
    expect(label(1_500_000)).toBe("≥ 1,5tr");
    expect(label(500)).toBe("≥ 500");
    expect(label(1500)).toBe("≥ 1.500");
  });
});

describe("filtersToParamsPatch", () => {
  it("liệt kê đủ khoá, khoá mặc định là undefined để xoá khỏi URL", () => {
    expect(filtersToParamsPatch(EMPTY_FILTERS)).toEqual({
      q: undefined,
      type: undefined,
      cat: undefined,
      date: undefined,
      from: undefined,
      to: undefined,
      min: undefined,
      max: undefined,
    });
  });

  it("giữ giá trị đang lọc", () => {
    const patch = filtersToParamsPatch({
      ...EMPTY_FILTERS,
      type: "expense",
      categoryIds: ["a", "b"],
      date: "custom",
      from: "2025-11-01",
      to: "2025-11-17",
      minAmount: 50000,
    });
    expect(patch).toMatchObject({
      type: "expense",
      cat: "a,b",
      date: "custom",
      from: "2025-11-01",
      to: "2025-11-17",
      min: "50000",
      max: undefined,
    });
  });
});
