import { describe, expect, it } from "vitest";
import {
  addMonthsFromDeadline,
  type GoalCycleInput,
  goalRoom,
  isCycleSkipped,
  summarizeGoalCycles,
} from "./index";

const million = 1_000_000;
function input(overrides: Partial<GoalCycleInput> = {}): GoalCycleInput {
  return {
    target: 12 * million,
    deadline: "2026-08-31",
    renewMonths: 12,
    cycleStart: "2025-09-01",
    status: "active",
    balance: 0,
    spends: [],
    skips: [],
    ...overrides,
  };
}
function summary(
  overrides: Partial<GoalCycleInput> = {},
  today = "2027-09-01",
) {
  return summarizeGoalCycles(input(overrides), today);
}

describe("mục tiêu định kỳ", () => {
  it("1. xếp chi muộn vào kỳ cũ nhất còn thiếu", () => {
    const result = summary(
      {
        balance: million,
        spends: [
          {
            id: "a",
            occurredAt: "2026-10-05T09:00:00+07:00",
            date: "2026-10-05",
            amount: 12 * million,
          },
        ],
      },
      "2027-01-01",
    );
    expect(result).toMatchObject({
      needed: 24 * million,
      spent: 12 * million,
      missing: 11 * million,
    });
  });

  it("2. cộng các khoản chi sớm cùng kỳ", () => {
    expect(
      summary(
        {
          spends: [
            {
              id: "a",
              occurredAt: "2026-01-01T09:00:00+07:00",
              date: "2026-01-01",
              amount: 5 * million,
            },
            {
              id: "b",
              occurredAt: "2026-02-01T09:00:00+07:00",
              date: "2026-02-01",
              amount: 7 * million,
            },
          ],
        },
        "2026-08-31",
      ).missing,
    ).toBe(0);
  });

  it("3. không lăn chi dư sang kỳ sau", () => {
    const result = summary(
      {
        spends: [
          {
            id: "a",
            occurredAt: "2026-01-01T09:00:00+07:00",
            date: "2026-01-01",
            amount: 15 * million,
          },
          {
            id: "b",
            occurredAt: "2027-01-01T09:00:00+07:00",
            date: "2027-01-01",
            amount: 9 * million,
          },
        ],
      },
      "2027-01-01",
    );
    expect(result.spent).toBe(21 * million);
    expect(result.missing).toBe(3 * million);
    expect(result.cycles[0]?.spentExcess).toBe(3 * million);
  });

  it("4. bỏ qua kỳ không chi để số dư dành cho kỳ sau", () => {
    expect(
      summary(
        {
          balance: 12 * million,
          skips: [{ cycleStart: "2025-09-01", cycleDeadline: "2026-08-31" }],
        },
        "2027-01-01",
      ).missing,
    ).toBe(0);
  });

  it("5. skip có chi không hiệu lực", () => {
    const data = input({
      spends: [
        {
          id: "a",
          occurredAt: "2026-01-01T09:00:00+07:00",
          date: "2026-01-01",
          amount: 4 * million,
        },
      ],
      skips: [{ cycleStart: "2025-09-01", cycleDeadline: "2026-08-31" }],
    });
    expect(isCycleSkipped(data, 0, "2026-08-31")).toBe(false);
    expect(summarizeGoalCycles(data, "2026-08-31").needed).toBe(12 * million);
  });

  it("6. chuyển tiền ra khiến cần nạp bù", () => {
    expect(summary({ balance: 8 * million }, "2026-08-31").missing).toBe(
      4 * million,
    );
  });

  it("7. hũ âm do chi dư cần nạp bù", () => {
    const result = summary(
      {
        balance: -2 * million,
        spends: [
          {
            id: "a",
            occurredAt: "2026-01-01T09:00:00+07:00",
            date: "2026-01-01",
            amount: 14 * million,
          },
        ],
      },
      "2026-08-31",
    );
    expect(result).toMatchObject({
      spent: 12 * million,
      progress: 10 * million,
      missing: 2 * million,
    });
  });

  it("8. chi trước chỉ lấp một kỳ kế tiếp", () => {
    const result = summary(
      {
        balance: -12 * million,
        spends: [
          {
            id: "a",
            occurredAt: "2026-01-01T09:00:00+07:00",
            date: "2026-01-01",
            amount: 12 * million,
          },
          {
            id: "b",
            occurredAt: "2026-08-28T09:00:00+07:00",
            date: "2026-08-28",
            amount: 12 * million,
          },
        ],
      },
      "2026-08-28",
    );
    expect(result).toMatchObject({
      currentIndex: 0,
      highestIndex: 1,
      needed: 24 * million,
      progress: 12 * million,
      missing: 12 * million,
    });
    expect(result.cycles[1]?.prepaid).toBe(12 * million);
  });

  it("9. target mới giữ chi của kỳ hiện tại", () => {
    expect(
      summary(
        {
          target: 14 * million,
          deadline: "2027-08-31",
          cycleStart: "2026-09-01",
          balance: 2 * million,
          spends: [
            {
              id: "a",
              occurredAt: "2027-08-31T09:00:00+07:00",
              date: "2027-08-31",
              amount: 6 * million,
            },
          ],
        },
        "2027-08-31",
      ).missing,
    ).toBe(6 * million);
  });

  it("10. nhiều kỳ quá hạn đều tính cần", () => {
    const result = summary({}, "2029-08-01");
    expect(result).toMatchObject({
      needed: 48 * million,
      missing: 48 * million,
    });
    expect(
      result.cycles.filter((cycle) => cycle.index < result.currentIndex).length,
    ).toBe(3);
  });

  it("11. mục tiêu không lặp vẫn nhận chi sau hạn", () => {
    const result = summary({
      renewMonths: null,
      balance: 6 * million,
      spends: [
        {
          id: "a",
          occurredAt: "2027-01-01T09:00:00+07:00",
          date: "2027-01-01",
          amount: 6 * million,
        },
      ],
    });
    expect(result).toMatchObject({
      spent: 6 * million,
      progress: 12 * million,
      missing: 0,
    });
  });

  it("12. mục tiêu không lặp cũ tính số dư và chi", () => {
    expect(
      summary(
        {
          renewMonths: null,
          balance: 4 * million,
          spends: [
            {
              id: "a",
              occurredAt: "2026-01-01T09:00:00+07:00",
              date: "2026-01-01",
              amount: 4 * million,
            },
          ],
        },
        "2026-08-31",
      ).missing,
    ).toBe(4 * million);
  });

  it("13. không tính khoản chi tương lai", () => {
    expect(
      summary({
        spends: [
          {
            id: "a",
            occurredAt: "2027-10-01T09:00:00+07:00",
            date: "2027-10-01",
            amount: 12 * million,
          },
        ],
      }).spent,
    ).toBe(0);
  });

  it("14. cùng ngày xếp ổn định theo id", () => {
    const result = summary({
      spends: [
        {
          id: "b",
          occurredAt: "2026-01-01T09:00:00+07:00",
          date: "2026-01-01",
          amount: 9 * million,
        },
        {
          id: "a",
          occurredAt: "2026-01-01T09:00:00+07:00",
          date: "2026-01-01",
          amount: 15 * million,
        },
      ],
    });
    expect(result.cycles[0]?.spentExcess).toBe(3 * million);
  });

  it("kẹp ngày 31 theo deadline gốc, không cộng dồn ngày đã kẹp", () => {
    expect(addMonthsFromDeadline("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsFromDeadline("2026-01-31", 2)).toBe("2026-03-31");
  });

  it("chi đúng ngày hạn thuộc kỳ đó", () => {
    expect(
      summary(
        {
          spends: [
            {
              id: "a",
              occurredAt: "2026-08-31T09:00:00+07:00",
              date: "2026-08-31",
              amount: 12 * million,
            },
          ],
        },
        "2026-09-01",
      ).cycles[0]?.spentCapped,
    ).toBe(12 * million);
  });

  it("skip từ mốc cũ không hiệu lực", () => {
    expect(
      isCycleSkipped(
        input({
          cycleStart: "2026-09-01",
          skips: [{ cycleStart: "2025-09-01", cycleDeadline: "2026-08-31" }],
        }),
        0,
        "2026-09-01",
      ),
    ).toBe(false);
  });

  it("goalRoom dùng đúng số còn thiếu", () => {
    expect(goalRoom(input({ balance: 8 * million }), "2026-08-31")).toBe(
      4 * million,
    );
  });
});
