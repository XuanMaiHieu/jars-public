import { describe, expect, it } from "vitest";
import { legacyGoalStatus } from "./goal-card-legacy-status-logic";

const base = {
  deadline: "2026-12-31",
  feedMonthly: null,
  feedBps: 2500,
  status: "active",
  balance: 0,
  daysToDeadline: 29,
  target: 12_000_000,
  today: "2026-12-02",
};

describe("trạng thái thẻ mục tiêu cũ", () => {
  it("hiện nhịp phần trăm khi mục tiêu còn hạn", () => {
    expect(legacyGoalStatus(base)).toEqual({
      statusLine: "còn 1 tháng · nhận 25% mỗi lần nạp · đúng nhịp",
      late: false,
      reached: false,
    });
  });

  it("hiện quá hạn khi chưa đạt mục tiêu", () => {
    expect(legacyGoalStatus({ ...base, deadline: "2026-11-30" })).toEqual({
      statusLine: "Quá hạn",
      late: true,
      reached: false,
    });
  });

  it("ưu tiên trạng thái đã đạt khi đủ tiền dù quá hạn", () => {
    expect(
      legacyGoalStatus({
        ...base,
        deadline: "2026-11-30",
        balance: 12_000_000,
      }),
    ).toEqual({
      statusLine: "Đã đạt mục tiêu · tự dừng nhận",
      late: false,
      reached: true,
    });
  });
});
