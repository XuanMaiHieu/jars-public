import { describe, expect, it } from "vitest";
import {
  buildMonthSummaryModel,
  DEFAULT_SUMMARY_HEIGHT,
  type MonthSummaryInput,
  resolvePinnedVisibility,
} from "./month-summary-logic";

const base: MonthSummaryInput = {
  income: 13_083_000,
  expense: 9_700_667,
  opening: null,
  closing: 137_520_258,
  adjustments: 0,
  projected: false,
  startCheckpoint: { at: "2026-11-01T00:00:00+07:00", amount: 134_137_924 },
  loanNet: 0,
  investNet: 0,
};

function model(
  summary: Partial<MonthSummaryInput> = {},
  month = "2026-11",
  nowMonth = "2026-11",
  firstCheckpointAt: string | null = "2026-11-01T00:00:00+07:00",
) {
  return buildMonthSummaryModel({
    month,
    nowMonth,
    firstCheckpointAt,
    counts: { income: 1, expense: 22 },
    summary: { ...base, ...summary },
  });
}

describe("buildMonthSummaryModel — số dư", () => {
  it("tháng hiện tại", () => {
    const m = model();
    expect(m).toMatchObject({
      headlineLabel: "Số dư hiện tại",
      headlineNumberText: "137.520.258",
      headlineFullText: "137.520.258 ₫",
      headlineTone: "tx",
      canCheckpoint: true,
      showNetPill: true,
      projectedBadge: null,
      pinnedBalanceText: "137.520.258 ₫",
    });
  });
  it("tháng đã qua không chốt được", () => {
    const m = model({}, "2026-10", "2026-11");
    expect(m.headlineLabel).toBe("Số dư cuối tháng");
    expect(m.canCheckpoint).toBe(false);
  });
  it("tháng tương lai dự kiến", () => {
    expect(model({ projected: true }, "2026-12").projectedBadge).toBe(
      "dự kiến",
    );
  });
  it("số dư âm", () => {
    const m = model({ closing: -5000 });
    expect(m.headlineTone).toBe("err");
    expect(m.pinnedBalanceTone).toBe("err");
    expect(m.headlineFullText).toBe("−5.000 ₫");
  });
  it("chưa có số dư (closing null)", () => {
    const m = model({ closing: null });
    expect(m.headlineLabel).toBe("Thu − chi tháng này");
    expect(m.headlineNumberText).toBe("+3.382.333");
    expect(m.showNetPill).toBe(false);
    expect(m.hasClosing).toBe(false);
    expect(m.pinnedBalanceText).toBeNull();
  });
});

describe("buildMonthSummaryModel — thu / chi", () => {
  it("net dương", () => {
    const m = model();
    expect(m.netText).toBe("+3.382.333");
    expect(m.netTone).toBe("inc");
    expect(m.incomeText).toBe("+13.083.000");
    expect(m.expenseText).toBe("−9.700.667");
    expect(m.incomeUnsignedText).toBe("13.083.000");
    expect(m.expenseUnsignedText).toBe("9.700.667");
    expect(m.incomeCountLabel).toBe("Thu nhập · 1 GD");
    expect(m.expenseCountLabel).toBe("Chi tiêu · 22 GD");
    expect(m.mobileIncomeCountLabel).toBe("Thu · 1 GD");
    expect(m.mobileExpenseCountLabel).toBe("Chi · 22 GD");
  });
  it("net âm", () => {
    const m = model({ income: 100, expense: 500 });
    expect(m.netText).toBe("−400");
    expect(m.netTone).toBe("exp");
  });
  it("net bằng 0", () => {
    const m = model({ income: 500, expense: 500 });
    expect(m.netText).toBe("0");
    expect(m.netTone).toBe("tx2");
  });
});

describe("buildMonthSummaryModel — thanh tỷ lệ", () => {
  it("có thu, có chi", () => {
    const m = model();
    expect(m).toMatchObject({
      spentPct: 74,
      barTrackTone: "inc",
      barFillPct: 74,
      spentBadgeText: "74%",
      desktopSpentLabel: "Đã chi 74%",
      desktopSpentTone: "exp",
    });
  });
  it("có thu, chưa chi", () => {
    const m = model({ income: 1000, expense: 0 });
    expect(m).toMatchObject({
      barTrackTone: "inc",
      barFillPct: 0,
      spentBadgeText: "0%",
      desktopSpentLabel: "Đã chi 0%",
      desktopSpentTone: "tx3",
    });
  });
  it("chưa có thu, có chi", () => {
    const m = model({ income: 0, expense: 500 });
    expect(m).toMatchObject({
      barTrackTone: "s3",
      barFillPct: 100,
      spentBadgeText: null,
      desktopSpentLabel: "Chưa có thu nhập",
      desktopSpentTone: "tx3",
    });
  });
  it("chưa có gì", () => {
    const m = model({ income: 0, expense: 0 });
    expect(m).toMatchObject({
      barTrackTone: "s3",
      barFillPct: 0,
      spentBadgeText: null,
      desktopSpentLabel: "Chưa phát sinh",
    });
  });
});

describe("buildMonthSummaryModel — đầu tháng", () => {
  it("chuyển từ tháng trước", () => {
    expect(model({ opening: 1000 }, "2026-12", "2026-12").opening).toEqual({
      icon: "history",
      hasAmount: true,
      label: "Đầu tháng (T11)",
      valueText: "1.000",
      valueTone: "tx",
    });
  });
  it("T1 chuyển từ T12", () => {
    const o = model({ opening: -1 }, "2027-01", "2027-01").opening;
    expect(o).toMatchObject({ label: "Đầu tháng (T12)", valueTone: "err" });
  });
  it("lần chốt đúng 01 của tháng", () => {
    expect(model().opening).toEqual({
      icon: "history",
      hasAmount: true,
      label: "Đầu tháng 01/11",
      valueText: "134.137.924",
      valueTone: "tx",
    });
  });
  it("chưa có số dư", () => {
    const s = { startCheckpoint: null, closing: null };
    expect(model(s, "2026-11", "2026-11", null).opening).toEqual({
      icon: "info",
      hasAmount: false,
      fallbackText: "Chưa có số dư",
    });
    expect(
      model(s, "2026-10", "2026-11", "2026-11-01T00:00:00+07:00").opening,
    ).toEqual({
      icon: "info",
      hasAmount: false,
      fallbackText: "Chưa có số dư · Bắt đầu từ lần chốt 01/11",
    });
  });
});

describe("buildMonthSummaryModel — điều chỉnh & mượn nợ", () => {
  it("không có điều chỉnh thì ẩn", () => {
    expect(model().adjustment).toBeNull();
  });
  it("điều chỉnh dương", () => {
    expect(model({ adjustments: 1 }).adjustment).toEqual({
      operator: "+",
      equationText: "Điều chỉnh 1 ₫",
      mobileText: "Điều chỉnh +1 ₫",
    });
  });
  it("điều chỉnh âm", () => {
    expect(model({ adjustments: -5000 }).adjustment).toEqual({
      operator: "−",
      equationText: "Điều chỉnh 5.000 ₫",
      mobileText: "Điều chỉnh −5.000 ₫",
    });
  });
  it("không viết tắt Đ/c", () => {
    const a = model({ adjustments: 7 }).adjustment;
    expect(JSON.stringify(a)).not.toContain("Đ/c");
  });
  it("mượn nợ", () => {
    expect(model().loan).toBeNull();
    expect(model({ loanNet: -200_000 }).loan).toEqual({
      operator: "−",
      equationText: "Mượn · nợ 200.000",
      mobileText: "Mượn · nợ −200.000",
    });
    expect(model({ loanNet: 50_000 }).loan?.operator).toBe("+");
  });
  it("đầu tư (ẩn khi = 0)", () => {
    expect(model().invest).toBeNull();
    expect(model({ investNet: -14_050_000 }).invest).toEqual({
      operator: "−",
      equationText: "Đầu tư 14.050.000",
      mobileText: "Đầu tư −14.050.000",
    });
    expect(model({ investNet: 13_650_000 }).invest).toEqual({
      operator: "+",
      equationText: "Đầu tư 13.650.000",
      mobileText: "Đầu tư +13.650.000",
    });
  });
});

describe("resolvePinnedVisibility", () => {
  const h = 200; // showAt = 180, hideAt = 164
  const call = (scrollY: number, currentlyPinned: boolean, hasContent = true) =>
    resolvePinnedVisibility({
      scrollY,
      summaryHeight: h,
      currentlyPinned,
      hasContent,
    });
  it("hiện khi vượt ngưỡng", () => {
    expect(call(179, false)).toBe(false);
    expect(call(180, false)).toBe(true);
  });
  it("giữ trong vùng trễ", () => {
    expect(call(170, true)).toBe(true);
    expect(call(170, false)).toBe(false);
  });
  it("ẩn khi cuộn ngược dưới ngưỡng ẩn", () => {
    expect(call(164, true)).toBe(true);
    expect(call(163, true)).toBe(false);
  });
  it("không có nội dung hoặc scrollY không hợp lệ", () => {
    expect(call(500, true, false)).toBe(false);
    expect(call(Number.NaN, true)).toBe(false);
  });
  it("chưa đo được chiều cao thì dùng mặc định", () => {
    const showAt = DEFAULT_SUMMARY_HEIGHT - 20;
    const r = (y: number) =>
      resolvePinnedVisibility({
        scrollY: y,
        summaryHeight: 0,
        currentlyPinned: false,
        hasContent: true,
      });
    expect(r(showAt - 1)).toBe(false);
    expect(r(showAt)).toBe(true);
  });
});
