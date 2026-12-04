import { describe, expect, it } from "vitest";
import { resolvePeriod } from "../stats/period";
import {
  type AmountRow,
  baseAt,
  computeChain,
  crossedThresholds,
  dailySeries,
  median,
  roundUpTo50k,
  type SpendRow,
  scopeMatcher,
  spentPerPeriod,
  statusOf,
} from "./calc";
import {
  calendarPeriod,
  firstPeriodOf,
  lastPeriodOf,
  nextPeriod,
  type PeriodSpec,
  periodOf,
  periodsEndingAt,
  previousPeriod,
} from "./period";

const month = (
  startDate: string,
  endDate: string | null = null,
): PeriodSpec => ({
  period: "month",
  startDate,
  endDate,
});

describe("periodOf (giờ VN, PRD-04 §4.1)", () => {
  it("tuần bắt đầu thứ Hai 00:00 +07:00, hết Chủ nhật", () => {
    const b: PeriodSpec = {
      period: "week",
      startDate: "2026-01-01",
      endDate: null,
    };
    const p = periodOf(b, "2026-11-18");
    expect(p).toEqual({
      key: "2026-W47",
      firstDay: "2026-11-16",
      lastDay: "2026-11-22",
      start: "2026-11-16T00:00:00+07:00",
      end: "2026-11-23T00:00:00+07:00",
    });
    // Chủ nhật vẫn thuộc tuần trước, thứ Hai mở tuần mới.
    expect(periodOf(b, "2026-11-15")?.firstDay).toBe("2026-11-09");
    expect(periodOf(b, "2026-11-16")?.firstDay).toBe("2026-11-16");
  });

  it("tuần vắt qua hai tháng không bị cắt (edge case 9)", () => {
    const b: PeriodSpec = {
      period: "week",
      startDate: "2026-01-01",
      endDate: null,
    };
    const p = periodOf(b, "2026-11-01");
    expect(p?.firstDay).toBe("2026-10-26");
    expect(p?.lastDay).toBe("2026-11-01");
    expect(p?.key).toBe("2026-W44");
  });

  it("khoá tuần ISO ở đầu/cuối năm", () => {
    const b: PeriodSpec = {
      period: "week",
      startDate: "2025-01-01",
      endDate: null,
    };
    expect(periodOf(b, "2026-01-01")?.key).toBe("2026-W01"); // thứ Năm
    expect(periodOf(b, "2025-12-29")?.key).toBe("2026-W01");
    expect(periodOf(b, "2025-12-28")?.key).toBe("2025-W52");
  });

  it("tháng và năm", () => {
    const m = periodOf(month("2026-01-01"), "2026-02-10");
    expect(m).toEqual({
      key: "2026-02",
      firstDay: "2026-02-01",
      lastDay: "2026-02-28",
      start: "2026-02-01T00:00:00+07:00",
      end: "2026-03-01T00:00:00+07:00",
    });
    const y = periodOf(
      { period: "year", startDate: "2025-06-01", endDate: null },
      "2026-11-18",
    );
    expect(y?.key).toBe("2026");
    expect(y?.firstDay).toBe("2026-01-01");
    expect(y?.end).toBe("2027-01-01T00:00:00+07:00");
  });

  it("tạo ngày 17/11: kỳ đầu tính cả tháng (edge case 1), kỳ trước đó là null", () => {
    const b = month("2026-11-17");
    expect(firstPeriodOf(b).firstDay).toBe("2026-11-01");
    expect(periodOf(b, "2026-11-05")?.firstDay).toBe("2026-11-01");
    expect(periodOf(b, "2026-10-31")).toBeNull();
  });

  it("custom: một kỳ duy nhất, gồm cả hai đầu", () => {
    const b: PeriodSpec = {
      period: "custom",
      startDate: "2026-12-01",
      endDate: "2026-12-05",
    };
    expect(periodOf(b, "2026-11-30")).toBeNull();
    const p = periodOf(b, "2026-12-05");
    expect(p?.key).toBe("custom");
    expect(p?.start).toBe("2026-12-01T00:00:00+07:00");
    expect(p?.end).toBe("2026-12-06T00:00:00+07:00");
    expect(periodOf(b, "2026-12-06")).toBeNull();
    expect(nextPeriod(b, firstPeriodOf(b))).toBeNull();
    expect(previousPeriod(b, firstPeriodOf(b))).toBeNull();
  });

  it("end_date của kỳ định kỳ: dừng sau kỳ chứa ngày đó", () => {
    const b = month("2026-01-01", "2026-03-15");
    expect(lastPeriodOf(b)?.key).toBe("2026-03");
    expect(periodOf(b, "2026-03-31")?.key).toBe("2026-03");
    expect(periodOf(b, "2026-04-01")).toBeNull();
    expect(lastPeriodOf(month("2026-01-01"))).toBeNull();
  });

  it("periodsEndingAt: liền kề, không trước kỳ đầu, trần 520/120/50", () => {
    const b = month("2026-09-20");
    const target = calendarPeriod("month", "2026-11-10");
    expect(periodsEndingAt(b, target, 6).map((p) => p.key)).toEqual([
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
    const old = (period: "week" | "month" | "year"): PeriodSpec => ({
      period,
      startDate: "1900-01-01",
      endDate: null,
    });
    const cap = (period: "week" | "month" | "year", day: string) =>
      periodsEndingAt(old(period), calendarPeriod(period, day), 100_000).length;
    expect(cap("month", "2026-11-10")).toBe(120);
    expect(cap("week", "2026-11-10")).toBe(520);
    expect(cap("year", "2026-11-10")).toBe(50);
  });
});

describe("calendarPeriod khớp resolvePeriod của Thống kê", () => {
  it("cùng ranh giới tuần/tháng/năm trên nhiều ngày (gồm năm nhuận, đầu/cuối năm)", () => {
    const days = [
      "2024-02-29",
      "2026-02-28",
      "2025-12-29",
      "2026-01-01",
      "2026-11-01",
      "2026-11-15",
      "2026-11-16",
      "2026-12-31",
      "2027-01-03",
    ];
    for (const period of ["week", "month", "year"] as const) {
      for (const d of days) {
        const info = resolvePeriod(period, d, d);
        const p = calendarPeriod(period, d);
        expect([p.firstDay, p.lastDay]).toEqual([info.from, info.to]);
      }
    }
  });
});

describe("statusOf (bảng trạng thái §4.4)", () => {
  it("ok: dưới ngưỡng và dự báo không vượt", () => {
    expect(statusOf(300, 1000, 80, 900)).toBe("ok");
    expect(statusOf(300, 1000, 80, null)).toBe("ok");
    expect(statusOf(300, 1000, 80, 1000)).toBe("ok"); // projected == available chưa vượt
  });
  it("watch: dự báo vượt nhưng chưa tới ngưỡng", () => {
    expect(statusOf(300, 1000, 80, 1001)).toBe("watch");
  });
  it("warn: chạm đúng ngưỡng (so nguyên, không lệch float)", () => {
    expect(statusOf(800, 1000, 80, 800)).toBe("warn");
    expect(statusOf(799, 1000, 80, 799)).toBe("ok");
    expect(statusOf(1000, 1000, 80, 1000)).toBe("warn"); // đúng 100% chưa là over
  });
  it("over: quá 100%", () => {
    expect(statusOf(1001, 1000, 80, 1001)).toBe("over");
  });
  it("available <= 0 (rollover both): có chi hoặc âm là over, đúng 0 là warn", () => {
    expect(statusOf(0, -400, 80, null)).toBe("over");
    expect(statusOf(100, 0, 80, null)).toBe("over");
    expect(statusOf(0, 0, 80, null)).toBe("warn");
  });
});

describe("crossedThresholds", () => {
  const s = (
    spent: number,
    available: number | null = 1000,
    alertPct = 80,
  ) => ({
    spent,
    available,
    alertPct,
  });
  it("vừa qua ngưỡng → warn", () => {
    expect(crossedThresholds(s(700), s(800))).toBe("warn");
    expect(crossedThresholds(s(0), s(900))).toBe("warn");
  });
  it("vừa vượt 100% → over (thắng warn, kể cả nhảy một phát từ dưới ngưỡng)", () => {
    expect(crossedThresholds(s(990), s(1001))).toBe("over");
    expect(crossedThresholds(s(100), s(1500))).toBe("over");
  });
  it("đã ở trên ngưỡng / đã vượt trước đó thì im lặng", () => {
    expect(crossedThresholds(s(850), s(900))).toBeNull();
    expect(crossedThresholds(s(1100), s(1200))).toBeNull();
    expect(crossedThresholds(s(500), s(600))).toBeNull();
  });
  it("đúng 100% là warn, không phải over", () => {
    expect(crossedThresholds(s(900), s(1000))).toBeNull(); // đã qua ngưỡng từ trước
    expect(crossedThresholds(s(700), s(1000))).toBe("warn");
  });
  it("không có hạn mức thì không cảnh báo", () => {
    expect(crossedThresholds(s(0, null), s(500, null))).toBeNull();
  });
});

describe("computeChain (chuyển dư §4.3)", () => {
  const periods = ["2026-08", "2026-09", "2026-10", "2026-11"].map((m) =>
    calendarPeriod("month", `${m}-01`),
  );
  const amounts: AmountRow[] = [{ effectiveFrom: "2026-08-01", amount: 1000 }];
  const spent = [400, 1800, 500, 200];
  const carry = (r: "none" | "surplus" | "both", a = amounts, s = spent) =>
    computeChain(periods, s, a, r).map((c) => c.carryIn);

  it("none: mỗi kỳ độc lập", () => {
    expect(carry("none")).toEqual([0, 0, 0, 0]);
  });
  it("surplus: chỉ chuyển phần dư dương", () => {
    // T8 dư 600; T9 có 1600 chi 1800 → không chuyển; T10 có 1000 dư 500
    expect(carry("surplus")).toEqual([0, 600, 0, 500]);
  });
  it("both: phần vượt trừ vào kỳ sau", () => {
    // T9 có 1600 chi 1800 (-200); T10 có 800 dư 300
    expect(carry("both")).toEqual([0, 600, -200, 300]);
    const t10 = computeChain(periods, spent, amounts, "both")[2];
    expect(t10?.available).toBe(800);
  });
  it("both: available có thể âm", () => {
    const c = computeChain(periods, [400, 3000, 500, 200], amounts, "both");
    expect(c[2]?.available).toBe(-400); // 1000 + (1600 - 3000)
    expect(c[3]?.carryIn).toBe(-900);
  });
  it("kỳ chưa có hạn mức làm đứt chuỗi", () => {
    const late: AmountRow[] = [{ effectiveFrom: "2026-09-01", amount: 1000 }];
    const c = computeChain(periods, [5000, 300, 300, 0], late, "both");
    expect(c[0]?.available).toBeNull();
    expect(c[1]?.carryIn).toBe(0); // T8 không có hạn mức → T9 không nhận gì
    expect(c[2]?.carryIn).toBe(700);
  });
  it("hạn mức theo lịch sử: dòng hiệu lực lớn nhất <= đầu kỳ", () => {
    const hist: AmountRow[] = [
      { effectiveFrom: "2026-08-01", amount: 1000 },
      { effectiveFrom: "2026-10-01", amount: 2000 },
    ];
    expect(baseAt(hist, "2026-09-01")).toBe(1000);
    expect(baseAt(hist, "2026-10-01")).toBe(2000);
    expect(baseAt(hist, "2026-07-01")).toBeNull();
  });
});

describe("spent / daily / scope", () => {
  const periods = [
    calendarPeriod("month", "2026-10-01"),
    calendarPeriod("month", "2026-11-01"),
  ];
  const rows: SpendRow[] = [
    { categoryId: "a", day: "2026-09-30", amount: 1 }, // trước mọi kỳ
    { categoryId: "a", day: "2026-10-31", amount: 10 },
    { categoryId: "b", day: "2026-10-31", amount: 20 },
    { categoryId: "a", day: "2026-11-01", amount: 100 },
    { categoryId: "a", day: "2026-12-01", amount: 1000 }, // sau mọi kỳ
  ];
  it("cộng theo kỳ, bỏ ngoài kỳ, lọc theo phạm vi", () => {
    const all = () => true;
    expect(spentPerPeriod(periods, rows, all)).toEqual([30, 100]);
    expect(
      spentPerPeriod(
        periods,
        rows,
        scopeMatcher({ scope: "include", categoryIds: ["a"] }),
      ),
    ).toEqual([10, 100]);
    expect(
      spentPerPeriod(
        periods,
        rows,
        scopeMatcher({ scope: "exclude", categoryIds: ["a"] }),
      ),
    ).toEqual([20, 0]);
  });
  it("dailySeries: luỹ kế, ngày tương lai là null", () => {
    const p = calendarPeriod("month", "2026-11-01");
    const d = dailySeries(p, rows, () => true, "2026-11-02");
    expect(d).toHaveLength(30);
    expect(d[0]).toEqual({ date: "2026-11-01", spent: 100, cumulative: 100 });
    expect(d[1]).toEqual({ date: "2026-11-02", spent: 0, cumulative: 100 });
    expect(d[2]?.cumulative).toBeNull();
  });
});

describe("median / làm tròn", () => {
  it("trung vị (chẵn = trung bình hai giữa) không bị khoản lớn kéo lệch", () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([910, 940, 700, 1500, 820, 17_000])).toBe(925);
  });
  it("làm tròn LÊN bội 50.000", () => {
    expect(roundUpTo50k(900_000)).toBe(900_000);
    expect(roundUpTo50k(900_001)).toBe(950_000);
    expect(roundUpTo50k(925_000)).toBe(950_000);
    expect(roundUpTo50k(1)).toBe(50_000);
  });
});
