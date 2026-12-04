import type { StatsBucket, StatsResult } from "@jars/core";
import { describe, expect, it } from "vitest";
import { paramsToFilters } from "../search/search-params";
import {
  buildCards,
  buildChartData,
  buildHead,
  buildTopRows,
  canGoNext,
  columnAriaLabels,
  defaultSelection,
  fallbackPeriodLabels,
  isEmptyPeriod,
  netText,
  periodLabels,
  prevCompare,
  resolveSelection,
  selectionInfo,
  selectionTitle,
  shiftAnchor,
  todayVn,
  topCategorySearchParams,
  xAxisLabels,
} from "./stats-logic";

const days = (
  from: string,
  vals: number[],
  inc: number[] = [],
): StatsBucket[] =>
  vals.map((expense, i) => {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return {
      key: d.toISOString().slice(0, 10),
      income: inc[i] ?? 0,
      expense,
    };
  });

function result(over: Partial<StatsResult>): StatsResult {
  return {
    range: { from: "2026-11-01", to: "2026-11-30" },
    buckets: [],
    prevBuckets: [],
    totals: { income: 0, expense: 0, incomeCount: 0, expenseCount: 0 },
    prevTotalsSamePoint: { income: 0, expense: 0 },
    todayIndex: null,
    topExpense: [],
    ...over,
  };
}

/** Tháng 11/2026 đến 16/11: chi 8.889.667, thu 13.083.000, kỳ trước cùng điểm 6.257.606. */
const novDay = [
  85000, 50000, 0, 0, 3176667, 35000, 90000, 250000, 0, 5000000, 10000, 90000,
  15000, 28000, 50000, 10000,
];
const nov = result({
  buckets: days(
    "2026-11-01",
    [...novDay, ...Array(14).fill(0)],
    [0, 0, 0, 0, 13083000],
  ),
  prevBuckets: days("2026-10-01", Array(31).fill(1000)),
  totals: {
    income: 13083000,
    expense: 8889667,
    incomeCount: 1,
    expenseCount: 15,
  },
  prevTotalsSamePoint: { income: 0, expense: 6257606 },
  todayIndex: 15,
  topExpense: [{ categoryId: "c1", amount: 5000000, count: 1 }],
});

describe("todayVn", () => {
  it("đổi sang ngày giờ VN", () => {
    expect(todayVn("2026-11-15T20:00:00.000Z")).toBe("2026-11-16");
    expect(todayVn("2026-11-16T10:00:00.000Z")).toBe("2026-11-16");
  });
});

describe("điều hướng kỳ", () => {
  it("shiftAnchor", () => {
    expect(shiftAnchor("week", "2026-11-12", -1)).toBe("2026-11-02");
    expect(shiftAnchor("month", "2026-01-15", -1)).toBe("2025-12-01");
    expect(shiftAnchor("year", "2026-11-16", 1)).toBe("2027-01-01");
  });
  it("fallbackPeriodLabels giữ tiêu đề kỳ khi đang tải", () => {
    expect(fallbackPeriodLabels("month", "2026-11-16", "2026-11-16")).toEqual({
      title: "Tháng 11, 2026",
      subtitle: "Đang tải…",
    });
    expect(fallbackPeriodLabels("week", "2026-11-16", "2026-11-16").title).toBe(
      "Tuần này",
    );
    expect(fallbackPeriodLabels("week", "2026-11-09", "2026-11-16").title).toBe(
      "Tuần trước",
    );
    expect(fallbackPeriodLabels("year", "2026-11-16", "2026-11-16")).toEqual({
      title: "Năm 2026",
      subtitle: "Đang tải…",
    });
  });
  it("không tiến quá kỳ hiện tại", () => {
    const today = "2026-11-16";
    expect(canGoNext("month", "2026-11-16", today)).toBe(false);
    expect(canGoNext("month", "2026-10-01", today)).toBe(true);
    expect(canGoNext("week", "2026-11-16", today)).toBe(false);
    expect(canGoNext("week", "2026-11-09", today)).toBe(true);
    expect(canGoNext("year", "2026-01-01", today)).toBe(false);
    expect(canGoNext("year", "2025-06-01", today)).toBe(true);
  });
  it("tuần chủ nhật 15/11 vẫn là tuần trước, 16/11 thì tiến được tới tuần mới", () => {
    expect(canGoNext("week", "2026-11-09", "2026-11-16")).toBe(true);
    expect(canGoNext("week", "2026-11-09", "2026-11-15")).toBe(false);
  });
});

describe("periodLabels", () => {
  it("tháng hiện tại", () => {
    expect(periodLabels("month", nov, "2026-11-16")).toEqual({
      title: "Tháng 11, 2026",
      subtitle: "1/11 – 16/11 · đang diễn ra",
    });
  });
  it("tháng đã qua", () => {
    const oct = result({ range: { from: "2026-10-01", to: "2026-10-31" } });
    expect(periodLabels("month", oct, "2026-11-16")).toEqual({
      title: "Tháng 10, 2026",
      subtitle: "1/10 – 31/10",
    });
  });
  it("tuần này / tuần trước", () => {
    const cur = result({
      range: { from: "2026-11-16", to: "2026-11-22" },
      todayIndex: 0,
    });
    expect(periodLabels("week", cur, "2026-11-16")).toEqual({
      title: "Tuần này",
      subtitle: "16/11 – 22/11 · đang diễn ra",
    });
    const last = result({ range: { from: "2026-11-09", to: "2026-11-15" } });
    expect(periodLabels("week", last, "2026-11-16")).toEqual({
      title: "Tuần trước",
      subtitle: "09/11 – 15/11",
    });
  });
  it("tuần vắt qua 2 tháng và qua năm", () => {
    const w = result({ range: { from: "2026-10-26", to: "2026-11-01" } });
    expect(periodLabels("week", w, "2026-11-16")).toEqual({
      title: "Tuần 26/10",
      subtitle: "26/10 – 01/11",
    });
    const y = result({ range: { from: "2025-12-29", to: "2026-01-04" } });
    expect(periodLabels("week", y, "2026-11-16").subtitle).toBe(
      "29/12/2025 – 04/01/2026",
    );
  });
  it("năm", () => {
    const y = result({
      range: { from: "2026-01-01", to: "2026-12-31" },
      todayIndex: 10,
    });
    expect(periodLabels("year", y, "2026-11-16")).toEqual({
      title: "Năm 2026",
      subtitle: "T1 – T11 · đang diễn ra",
    });
    const past = result({ range: { from: "2025-01-01", to: "2025-12-31" } });
    expect(periodLabels("year", past, "2026-11-16").subtitle).toBe("T1 – T12");
  });
});

describe("trục X và chọn điểm", () => {
  it("tháng chỉ ghi các mốc", () => {
    const l = xAxisLabels("month", 30, false);
    expect(l.filter((x) => x !== null)).toEqual([
      "1",
      "5",
      "10",
      "15",
      "20",
      "25",
      "30",
    ]);
    expect(l[0]).toBe("1");
    expect(l[1]).toBeNull();
  });
  it("tuần T2…CN; năm mobile 1…12, desktop T1…T12", () => {
    expect(xAxisLabels("week", 7, false)).toEqual([
      "T2",
      "T3",
      "T4",
      "T5",
      "T6",
      "T7",
      "CN",
    ]);
    expect(xAxisLabels("year", 12, false)[11]).toBe("12");
    expect(xAxisLabels("year", 12, true)[0]).toBe("T1");
  });
  it("mặc định chọn hôm nay hoặc điểm cuối", () => {
    expect(defaultSelection(15, 30)).toBe(15);
    expect(defaultSelection(null, 30)).toBe(29);
    expect(defaultSelection(null, 0)).toBe(0);
  });
  it("điểm chọn sau hôm nay quay về hôm nay", () => {
    expect(resolveSelection(null, 15, 30)).toBe(15);
    expect(resolveSelection(3, 15, 30)).toBe(3);
    expect(resolveSelection(20, 15, 30)).toBe(15);
    expect(resolveSelection(20, null, 30)).toBe(20);
    expect(resolveSelection(40, null, 30)).toBe(29);
  });
});

describe("buildChartData", () => {
  it("tháng hiện tại: lũy kế, dừng ở hôm nay, kỳ trước đệm null", () => {
    const d = buildChartData("month", nov);
    expect(d.expense[15]).toBe(8889667);
    expect(d.expense[16]).toBeNull();
    expect(d.income[3]).toBe(0);
    expect(d.income[4]).toBe(13083000);
    expect(d.prev).toHaveLength(30);
    expect(d.prev[29]).toBe(30000);
  });
  it("tháng trước ngắn hơn: đệm null", () => {
    const mar = result({
      buckets: days("2026-03-01", Array(31).fill(1)),
      prevBuckets: days("2026-02-01", Array(28).fill(1)),
    });
    const d = buildChartData("month", mar);
    expect(d.prev[27]).toBe(28);
    expect(d.prev[28]).toBeNull();
  });
  it("kỳ đã qua: không cắt", () => {
    const d = buildChartData(
      "week",
      result({
        buckets: days(
          "2026-11-09",
          [0, 5000000, 10000, 90000, 15000, 28000, 50000],
        ),
        prevBuckets: days(
          "2026-11-02",
          [50000, 0, 0, 3176667, 35000, 90000, 250000],
        ),
      }),
    );
    expect(d.expense[6]).toBe(5193000);
    expect(d.prev[6]).toBe(3601667);
  });
  it("năm: theo từng tháng, không lũy kế", () => {
    const y = result({
      buckets: [
        { key: "2026-01", income: 5, expense: 10 },
        { key: "2026-02", income: 0, expense: 20 },
        { key: "2026-03", income: 0, expense: 0 },
      ],
      prevBuckets: [
        { key: "2025-01", income: 0, expense: 7 },
        { key: "2025-02", income: 0, expense: 8 },
        { key: "2025-03", income: 0, expense: 9 },
      ],
      todayIndex: 1,
    });
    const d = buildChartData("year", y);
    expect(d.expense).toEqual([10, 20, null]);
    expect(d.income).toEqual([5, 0, null]);
    expect(d.prev).toEqual([7, 8, 9]);
  });
});

describe("selectionInfo", () => {
  it("dải số tháng", () => {
    const d = buildChartData("month", nov);
    expect(selectionInfo("month", nov, d, 15)).toEqual({
      title: "Ngày 16/11",
      expenseLabel: "Chi lũy kế",
      incomeLabel: "Thu lũy kế",
      prevLabel: "Tháng 10",
      expense: "8.889.667",
      income: "13.083.000",
      prev: "16.000",
      net: "+4.193.333",
      netNegative: false,
      prevCompare: { text: "Chi cao hơn 55460%", tone: "exp" },
    });
  });
  it("tuần dùng ngày có số 0 đệm; năm dùng T11/26", () => {
    const w = result({
      buckets: days("2026-11-09", [1, 1, 1, 1, 1, 1, 1]),
      prevBuckets: days("2026-11-02", [1, 1, 1, 1, 1, 1, 1]),
    });
    expect(columnAriaLabels("week", w)[0]).toBe("09/11");
    expect(
      selectionInfo("week", w, buildChartData("week", w), 0).prevLabel,
    ).toBe("Tuần trước");
    const y = result({
      range: { from: "2026-01-01", to: "2026-12-31" },
      buckets: [{ key: "2026-11", income: 0, expense: 3 }],
      prevBuckets: [],
    });
    const info = selectionInfo("year", y, buildChartData("year", y), 0);
    expect(info.title).toBe("Tháng 11/2026");
    expect(info.prevCompare).toBeNull();
    expect(info.netNegative).toBe(true);
    expect(info.net).toBe("−3");
    expect(info.prevLabel).toBe("Chi 2025");
    expect(info.prev).toBe("—");
  });
});

describe("buildHead", () => {
  it("tháng hiện tại: +42%, so cùng thời điểm", () => {
    const h = buildHead("month", nov, "2026-11-16");
    expect(h.label).toBe("Đã chi tháng này");
    expect(h.amount).toBe("8.889.667");
    expect(h.delta).toEqual({ text: "+42%", direction: "up" });
    expect(h.compareText).toBe("so với 1/10 – 16/10 (6.257.606 ₫)");
  });
  it("giảm → hướng down", () => {
    const y = result({
      range: { from: "2026-01-01", to: "2026-12-31" },
      todayIndex: 10,
      prevBuckets: Array.from({ length: 12 }, (_, i) => ({
        key: `2025-${String(i + 1).padStart(2, "0")}`,
        income: 0,
        expense: 0,
      })),
      totals: {
        income: 0,
        expense: 113782207,
        incomeCount: 0,
        expenseCount: 338,
      },
      prevTotalsSamePoint: { income: 0, expense: 116388900 },
    });
    const h = buildHead("year", y, "2026-11-16");
    expect(h.delta).toEqual({ text: "−2%", direction: "down" });
    expect(h.compareText).toBe("so với T1 – T11/2025 (116.388.900 ₫)");
  });
  it("kỳ trước = 0 → ẩn chip", () => {
    const h = buildHead(
      "month",
      { ...nov, prevTotalsSamePoint: { income: 0, expense: 0 } },
      "2026-11-16",
    );
    expect(h.delta).toBeNull();
    expect(h.compareText).toContain("(0 ₫)");
  });
  it("tuần đã qua và tuần hiện tại", () => {
    const past = result({
      range: { from: "2026-11-09", to: "2026-11-15" },
      prevBuckets: days("2026-11-02", [0, 0, 0, 0, 0, 0, 0]),
      totals: { income: 0, expense: 5193000, incomeCount: 0, expenseCount: 7 },
      prevTotalsSamePoint: { income: 0, expense: 3601667 },
    });
    const h = buildHead("week", past, "2026-11-16");
    expect(h.label).toBe("Đã chi tuần 09/11 – 15/11");
    expect(h.delta?.text).toBe("+44%");
    expect(h.compareText).toBe("so với tuần 02/11 – 08/11 (3.601.667 ₫)");

    const cur = result({
      range: { from: "2026-11-16", to: "2026-11-22" },
      todayIndex: 0,
      prevBuckets: days("2026-11-09", [50000, 0, 0, 0, 0, 0, 0]),
      totals: { income: 0, expense: 10000, incomeCount: 0, expenseCount: 1 },
      prevTotalsSamePoint: { income: 0, expense: 50000 },
    });
    const c = buildHead("week", cur, "2026-11-16");
    expect(c.label).toBe("Đã chi tuần này");
    expect(c.delta).toEqual({ text: "−80%", direction: "down" });
    expect(c.compareText).toBe("so với T2 tuần trước (50.000 ₫)");
  });
});

describe("buildCards", () => {
  it("tháng hiện tại", () => {
    const c = buildCards("month", nov);
    expect(c.map((x) => x.value)).toEqual([
      "+13.083.000",
      "−8.889.667",
      "+4.193.333",
      "555.604",
    ]);
    expect(c[0]?.sub).toBe("1 giao dịch");
    expect(c[1]?.sub).toBe("15 giao dịch");
    expect(c[2]?.tone).toBe("tx");
    expect(c[3]).toMatchObject({
      label: "TB chi / ngày",
      sub: "16 ngày đã qua",
    });
  });
  it("kỳ Tháng có số dư: ô thứ 4 thành Số dư", () => {
    const c = buildCards("month", nov, {
      closing: 138_331_257,
      openingText: "đầu tháng 134.137.924",
    });
    expect(c[3]).toEqual({
      label: "Số dư",
      value: "138.331.257",
      tone: "tx",
      sub: "đầu tháng 134.137.924",
    });
  });
  it("số dư âm dùng màu err; closing null giữ TB chi / ngày; kỳ khác không đổi", () => {
    expect(
      buildCards("month", nov, { closing: -5, openingText: null })[3],
    ).toMatchObject({ value: "−5", tone: "err", sub: "" });
    expect(
      buildCards("month", nov, { closing: null, openingText: null })[3]?.label,
    ).toBe("TB chi / ngày");
    expect(
      buildCards("week", nov, { closing: 1, openingText: null })[3]?.label,
    ).toBe("TB chi / ngày");
  });
  it("chênh lệch âm dùng màu err; không thu nhập", () => {
    const w = result({
      range: { from: "2026-11-09", to: "2026-11-15" },
      buckets: days(
        "2026-11-09",
        [0, 5000000, 10000, 90000, 15000, 28000, 50000],
      ),
      totals: { income: 0, expense: 5193000, incomeCount: 0, expenseCount: 7 },
    });
    const c = buildCards("week", w);
    expect(c[0]).toMatchObject({ value: "0", sub: "không có" });
    expect(c[2]).toMatchObject({ value: "−5.193.000", tone: "err" });
    expect(c[3]).toMatchObject({ value: "741.857", sub: "7 ngày" });
  });
  it("năm: TB theo tháng đã qua, so năm trước", () => {
    const y = result({
      range: { from: "2026-01-01", to: "2026-12-31" },
      todayIndex: 10,
      buckets: Array.from({ length: 12 }, (_, i) => ({
        key: `2026-${String(i + 1).padStart(2, "0")}`,
        income: 0,
        expense: 0,
      })),
      prevBuckets: Array.from({ length: 12 }, (_, i) => ({
        key: `2025-${String(i + 1).padStart(2, "0")}`,
        income: 0,
        expense: i === 0 ? 12000 : 0,
      })),
      totals: { income: 0, expense: 110000, incomeCount: 0, expenseCount: 3 },
    });
    expect(buildCards("year", y)[3]).toEqual({
      label: "TB chi / tháng",
      value: "10.000",
      tone: "tx",
      sub: "năm 2025: 1.000",
    });
  });
  it("kỳ rỗng không chia cho 0", () => {
    const e = result({ buckets: [] });
    expect(buildCards("month", e)[3]?.value).toBe("0");
  });
});

describe("buildTopRows", () => {
  const cats = new Map([
    ["c1", { name: "Đột xuất", icon: "bolt", color: "#FF8E7E" }],
  ]);
  it("ghép danh mục, % tối thiểu 1, danh mục không rõ vẫn có tên", () => {
    const s = result({
      totals: { income: 0, expense: 8889667, incomeCount: 0, expenseCount: 5 },
      topExpense: [
        { categoryId: "c1", amount: 5000000, count: 1 },
        { categoryId: "gone", amount: 100, count: 2 },
      ],
    });
    const rows = buildTopRows(s, cats, 5);
    expect(rows[0]).toMatchObject({
      name: "Đột xuất",
      percent: 56,
      detail: "56% · 1 lần",
      amountText: "5.000.000",
    });
    expect(rows[1]).toMatchObject({
      name: "Danh mục đã xoá",
      percent: 1,
      icon: null,
    });
  });
  it("giới hạn dòng; tổng 0 → 0%", () => {
    const s = result({
      topExpense: Array.from({ length: 8 }, (_, i) => ({
        categoryId: `x${i}`,
        amount: 1,
        count: 1,
      })),
    });
    expect(buildTopRows(s, cats, 5)).toHaveLength(5);
    expect(buildTopRows(s, cats, 8)).toHaveLength(8);
    expect(buildTopRows(s, cats, 8)[0]?.percent).toBe(0);
  });
});

describe("isEmptyPeriod", () => {
  it("rỗng khi không có giao dịch", () => {
    expect(isEmptyPeriod(result({}))).toBe(true);
    expect(isEmptyPeriod(nov)).toBe(false);
  });
});

describe("dải số: chuỗi thuần", () => {
  it("selectionTitle", () => {
    expect(selectionTitle("month", "2026-11-16")).toBe("Ngày 16/11");
    expect(selectionTitle("week", "2026-11-09")).toBe("T2, 09/11");
    expect(selectionTitle("week", "2026-11-15")).toBe("CN, 15/11");
    expect(selectionTitle("year", "2026-08")).toBe("Tháng 8/2026");
  });
  it("netText", () => {
    expect(netText(5000, 2000)).toBe("+3.000");
    expect(netText(0, 2000)).toBe("−2.000");
    expect(netText(0, 0)).toBe("+0");
  });
  it("prevCompare", () => {
    expect(prevCompare(150, 100)).toEqual({
      text: "Chi cao hơn 50%",
      tone: "exp",
    });
    expect(prevCompare(50, 100)).toEqual({
      text: "Chi thấp hơn 50%",
      tone: "inc",
    });
    expect(prevCompare(100, 100)?.text).toBe("Chi bằng kỳ trước");
    expect(prevCompare(100, 0)).toBeNull();
    expect(prevCompare(100, null)).toBeNull();
  });
});

describe("topCategorySearchParams", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const range = { from: "2026-11-01", to: "2026-11-30" };

  it("loại Chi, danh mục, khoảng ngày của kỳ", () => {
    expect(topCategorySearchParams(id, range)).toEqual({
      type: "expense",
      cat: id,
      date: "custom",
      from: "2026-11-01",
      to: "2026-11-30",
    });
  });

  it("màn tìm kiếm đọc lại đúng bộ lọc", () => {
    expect(paramsToFilters(topCategorySearchParams(id, range))).toEqual({
      text: "",
      type: "expense",
      categoryIds: [id],
      date: "custom",
      from: "2026-11-01",
      to: "2026-11-30",
    });
  });
});
