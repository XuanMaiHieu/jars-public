import type {
  BudgetView,
  Category,
  LoanView,
  MonthSummary,
  Transaction,
} from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  buildBudgetThresholdAlertPayload,
  buildDailySummaryPayload,
  buildMorningCheckPayload,
  buildTransactionConfirmPayload,
} from "./messages";

const CAT: Category = {
  id: "c1",
  name: "Ăn sáng",
  type: "expense",
  icon: "bakery_dining",
  color: "#F5C451",
  sortOrder: 1,
  updatedAt: "2026-11-01T00:00:00Z",
  deletedAt: null,
  origin: "web",
};

const TX: Transaction = {
  id: "tx-1",
  occurredAt: "2026-11-28T08:15:00+07:00",
  categoryId: "c1",
  amount: 35_000,
  note: "phở bò",
  updatedAt: "2026-11-28T01:15:00Z",
  deletedAt: null,
  origin: "web",
};

const BUDGET: BudgetView = {
  id: "b1",
  name: "Ăn uống",
  icon: "restaurant",
  color: "#F7B267",
  period: "month",
  scope: "include",
  categoryIds: ["c1"],
  startDate: "2026-11-01",
  endDate: null,
  rollover: "none",
  alertPct: 80,
  sortOrder: 1,
  updatedAt: "2026-11-01T00:00:00Z",
  deletedAt: null,
  origin: "web",
  current: {
    key: "2026-11",
    start: "2026-11-01T00:00:00+07:00",
    end: "2026-12-01T00:00:00+07:00",
    firstDay: "2026-11-01",
    lastDay: "2026-11-30",
  },
  base: 1_000_000,
  carryIn: 0,
  available: 1_000_000,
  spent: 850_000,
  remaining: 150_000,
  pct: 85,
  expected: 900_000,
  pace: 0.94,
  perDay: 50_000,
  projected: 910_000,
  daysLeft: 3,
  status: "warn",
};

describe("Discord message builders", () => {
  it("tạo thẻ xác nhận nhập nhanh kèm nút Hoàn tác và tiến độ ngân sách", () => {
    const payload = buildTransactionConfirmPayload({
      tx: TX,
      category: CAT,
      balance: 10_000_000,
      budgets: [BUDGET],
    });
    expect(payload.embeds?.[0]?.title).toContain("−35.000");
    expect(
      payload.embeds?.[0]?.fields?.some(
        (f) => f.name === "Ngân sách liên quan",
      ),
    ).toBe(true);
    expect(payload.components?.[0]?.components[0]?.custom_id).toBe(
      "undo_tx:tx-1",
    );

    const undone = buildTransactionConfirmPayload({
      tx: TX,
      category: CAT,
      balance: 10_035_000,
      budgets: [BUDGET],
      undone: true,
    });
    expect(undone.embeds?.[0]?.title).toContain("hoàn tác");
    expect(undone.components?.[0]?.components[0]?.custom_id).toBe(
      "restore_tx:tx-1",
    );
  });

  it("tạo cảnh báo ngân sách warn và over", () => {
    const warn = buildBudgetThresholdAlertPayload({
      budget: BUDGET,
      level: "warn",
    });
    expect(warn.embeds?.[0]?.title).toContain("Sắp chạm hạn mức");

    const over = buildBudgetThresholdAlertPayload({
      budget: {
        ...BUDGET,
        spent: 1_200_000,
        remaining: -200_000,
        status: "over",
      },
      level: "over",
    });
    expect(over.embeds?.[0]?.title).toContain("Vượt ngân sách");
  });

  it("báo cáo sáng trả null khi mọi thứ ổn nếu includeOk=false", () => {
    expect(
      buildMorningCheckPayload({
        today: "2026-11-28",
        loans: [],
        budgets: [],
      }),
    ).toBeNull();

    const okPayload = buildMorningCheckPayload({
      today: "2026-11-28",
      loans: [],
      budgets: [],
      includeOk: true,
    });
    expect(okPayload?.embeds?.[0]?.title).toContain("Kiểm tra ngày 28/11/2026");

    const loan: LoanView = {
      id: "l1",
      direction: "lend",
      person: "Người mượn A",
      note: null,
      dueDate: "2026-11-25",
      updatedAt: "2026-11-01T00:00:00Z",
      deletedAt: null,
      origin: "web",
      principal: 1_000_000,
      repaid: 0,
      forgiven: 0,
      outstanding: 1_000_000,
      status: "overdue",
      daysToDue: -3,
      firstAt: "2026-11-01T00:00:00+07:00",
      lastAt: "2026-11-01T00:00:00+07:00",
      entryCount: 1,
    };
    const alertPayload = buildMorningCheckPayload({
      today: "2026-11-28",
      loans: [loan],
      budgets: [BUDGET],
    });
    expect(alertPayload?.embeds?.[0]?.fields).toHaveLength(2);
  });

  it("tạo tổng kết cuối ngày với thu/chi ngày và số dư đối chiếu", () => {
    const summary: MonthSummary = {
      income: 13_000_000,
      expense: 5_000_000,
      balance: 8_000_000,
      opening: 2_000_000,
      closing: 10_000_000,
      adjustments: 0,
      projected: false,
      startCheckpoint: null,
      loanNet: 0,
      investNet: 0,
    };
    const p = buildDailySummaryPayload({
      today: "2026-11-28",
      todayIncome: 0,
      todayExpense: 120_000,
      todayTxCount: 2,
      todayLoanCount: 0,
      monthSummary: summary,
      balance: 10_000_000,
    });
    expect(p.embeds?.[0]?.title).toContain("28/11/2026");
    expect(
      p.embeds?.[0]?.fields?.find((f) => f.name.includes("Số dư"))?.value,
    ).toContain("10.000.000");
  });
});
