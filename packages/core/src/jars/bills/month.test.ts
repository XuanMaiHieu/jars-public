import { describe, expect, it } from "vitest";
import {
  billCandidateDateRange,
  billDueDate,
  daysInCalendarMonth,
  isBillActiveInMonth,
} from "./month";

describe("hiệu lực khoản cố định theo tháng (PRD-07 §3.1)", () => {
  it("có hiệu lực khi start_month ≤ M ≤ end_month và chưa xoá mềm", () => {
    const bill = {
      startMonth: "2026-06",
      endMonth: "2026-12",
      deletedAt: null,
    };
    expect(isBillActiveInMonth(bill, "2026-05")).toBe(false);
    expect(isBillActiveInMonth(bill, "2026-06")).toBe(true);
    expect(isBillActiveInMonth(bill, "2026-09")).toBe(true);
    expect(isBillActiveInMonth(bill, "2026-12")).toBe(true);
    expect(isBillActiveInMonth(bill, "2027-01")).toBe(false);
  });

  it("không có hiệu lực khi khoản đã hết hạn end_month hoặc đã xoá mềm", () => {
    expect(
      isBillActiveInMonth(
        { startMonth: "2026-01", endMonth: "2026-11", deletedAt: null },
        "2026-12",
      ),
    ).toBe(false);
    expect(
      isBillActiveInMonth(
        {
          startMonth: "2026-01",
          endMonth: null,
          deletedAt: "2026-12-01T00:00:00.000Z",
        },
        "2026-12",
      ),
    ).toBe(false);
  });

  it("có hiệu lực vô hạn về sau khi end_month là null", () => {
    const bill = { startMonth: "2026-12", endMonth: null, deletedAt: null };
    expect(isBillActiveInMonth(bill, "2026-11")).toBe(false);
    expect(isBillActiveInMonth(bill, "2026-12")).toBe(true);
    expect(isBillActiveInMonth(bill, "2030-05")).toBe(true);
  });
});

describe("ngày chi thực tế của tháng (PRD-07 §3.1, §6 #5)", () => {
  it("ngày chi 31 trong tháng 2 lùi về ngày cuối tháng (28 năm thường, 29 năm nhuận)", () => {
    expect(daysInCalendarMonth("2026-02")).toBe(28);
    expect(daysInCalendarMonth("2028-02")).toBe(29);
    expect(billDueDate("2026-02", 31)).toBe("2026-02-28");
    expect(billDueDate("2028-02", 31)).toBe("2028-02-29");
  });

  it("ngày chi 31 trong tháng 30 ngày lùi về ngày 30 và giữ nguyên ở tháng 31 ngày", () => {
    expect(billDueDate("2026-04", 31)).toBe("2026-04-30");
    expect(billDueDate("2026-12", 31)).toBe("2026-12-31");
    expect(billDueDate("2026-12", 5)).toBe("2026-12-05");
  });

  it("tính đúng khoảng ngày ứng viên gồm tháng M và 7 ngày đầu tháng M+1 (kể cả qua năm)", () => {
    expect(billCandidateDateRange("2026-11")).toEqual({
      start: "2026-11-01",
      end: "2026-12-07",
    });
    expect(billCandidateDateRange("2026-12")).toEqual({
      start: "2026-12-01",
      end: "2027-01-07",
    });
  });
});
