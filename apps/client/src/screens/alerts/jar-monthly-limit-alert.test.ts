import type { JarView } from "@jars/core";
import { describe, expect, it } from "vitest";
import { jarMonthlyLimitAlert } from "./jar-monthly-limit-alert";

function makeSpend(
  status: "ok" | "warn" | "over",
  remaining: number,
  spent: number,
  pct: number,
): JarView {
  return {
    id: "j1",
    name: "Thiết yếu",
    icon: "home",
    color: "#22C55E",
    kind: "spend",
    parentId: null,
    startDate: "2026-01-01",
    target: null,
    deadline: null,
    feedBps: null,
    monthlyLimit: 4_000_000,
    status: "active",
    sortOrder: 0,
    updatedAt: "2026-12-01T00:00:00Z",
    deletedAt: null,
    origin: "web",
    balance: 5_000_000,
    monthIn: 5_000_000,
    monthSpent: spent,
    monthOut: spent,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress: null,
    monthlyLimitStatus: {
      month: "2026-12",
      limit: 4_000_000,
      spent,
      billExcluded: 0,
      billOverpay: 0,
      remaining,
      freeBalance: 5_000_000,
      spendableNow: remaining,
      pct,
      daysLeft: 10,
      perDay: 0,
      status,
    },
  };
}

describe("jarMonthlyLimitAlert", () => {
  it("không tạo cảnh báo khi chi tiêu còn dưới 80% giới hạn", () => {
    expect(
      jarMonthlyLimitAlert(
        makeSpend("ok", 2_000_000, 2_000_000, 50),
        "2026-12-10",
      ),
    ).toBeNull();
  });

  it("tạo cảnh báo warn khi chạm >= 80% hoặc vượt giới hạn tháng", () => {
    const warn = jarMonthlyLimitAlert(
      makeSpend("warn", 400_000, 3_600_000, 90),
      "2026-12-20",
    );
    expect(warn).toMatchObject({
      tone: "warn",
      tag: "Sắp chạm giới hạn",
      short: "Sắp chạm giới hạn tháng 12 · còn 0,4tr",
    });

    const over = jarMonthlyLimitAlert(
      makeSpend("over", -300_000, 4_300_000, 107.5),
      "2026-12-25",
    );
    expect(over).toMatchObject({
      tone: "warn",
      tag: "Vượt giới hạn tháng",
      short: "Đã vượt giới hạn tháng 12 +0,3tr",
    });
  });
});
