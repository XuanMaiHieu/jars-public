import { describe, expect, it } from "vitest";
import { JarsError } from "../domain/errors";
import {
  type AllocationGoalInput,
  type AllocationRule,
  allocateIncome,
} from "./allocate";

function sumLines(lines: readonly { jarId: string; amount: number }[]): number {
  let total = 0;
  for (const item of lines) {
    total += item.amount;
  }
  return total;
}

describe("allocateIncome", () => {
  it("chia lương 13_083_000 với 5 dòng fixed và remainder Tăng trưởng = 4_683_000", () => {
    const rules: AllocationRule[] = [
      { jarId: "thiet-yeu", kind: "fixed", value: 4_500_000 },
      { jarId: "suc-khoe", kind: "fixed", value: 1_300_000 },
      { jarId: "huong-thu", kind: "fixed", value: 1_400_000 },
      { jarId: "qua-le", kind: "fixed", value: 700_000 },
      { jarId: "du-phong", kind: "fixed", value: 500_000 },
      { jarId: "tang-truong", kind: "remainder" },
    ];

    const result = allocateIncome(13_083_000, rules);

    expect(result).toEqual({
      lines: [
        { jarId: "thiet-yeu", amount: 4_500_000 },
        { jarId: "suc-khoe", amount: 1_300_000 },
        { jarId: "huong-thu", amount: 1_400_000 },
        { jarId: "qua-le", amount: 700_000 },
        { jarId: "du-phong", amount: 500_000 },
        { jarId: "tang-truong", amount: 4_683_000 },
      ],
      shortfalls: [],
      reachedGoalIds: [],
    });
    expect(sumLines(result.lines)).toBe(13_083_000);
  });

  it("chia thưởng 30% / 10% / remainder", () => {
    const rules: AllocationRule[] = [
      { jarId: "qua-le", kind: "percent", value: 3000 },
      { jarId: "huong-thu", kind: "percent", value: 1000 },
      { jarId: "tang-truong", kind: "remainder" },
    ];

    const result = allocateIncome(5_000_000, rules);

    expect(result).toEqual({
      lines: [
        { jarId: "qua-le", amount: 1_500_000 },
        { jarId: "huong-thu", amount: 500_000 },
        { jarId: "tang-truong", amount: 3_000_000 },
      ],
      shortfalls: [],
      reachedGoalIds: [],
    });
    expect(sumLines(result.lines)).toBe(5_000_000);
  });

  it("kết hợp fixed + percent + remainder và giữ đúng thứ tự rules", () => {
    const rules: AllocationRule[] = [
      { jarId: "tang-truong", kind: "remainder" },
      { jarId: "tiet-kiem", kind: "percent", value: 2500 },
      { jarId: "nha-o", kind: "fixed", value: 2_000_000 },
      { jarId: "an-uong", kind: "fixed", value: 1_000_000 },
    ];
    const snapshot = rules.map((r) => ({ ...r }));

    const result = allocateIncome(7_000_000, rules);

    expect(result).toEqual({
      lines: [
        { jarId: "tang-truong", amount: 3_000_000 },
        { jarId: "tiet-kiem", amount: 1_000_000 },
        { jarId: "nha-o", amount: 2_000_000 },
        { jarId: "an-uong", amount: 1_000_000 },
      ],
      shortfalls: [],
      reachedGoalIds: [],
    });
    expect(rules).toEqual(snapshot);
    expect(sumLines(result.lines)).toBe(7_000_000);
  });

  describe("thiếu tiền cho fixed (shortfalls)", () => {
    it("nạp theo thứ tự ưu tiên, dòng sau nhận phần còn lại hoặc 0 và ghi shortfalls", () => {
      const rules: AllocationRule[] = [
        { jarId: "nha-o", kind: "fixed", value: 3_000_000 },
        { jarId: "an-uong", kind: "fixed", value: 2_000_000 },
        { jarId: "di-lai", kind: "fixed", value: 1_000_000 },
        { jarId: "tiet-kiem", kind: "percent", value: 5000 },
        { jarId: "tang-truong", kind: "remainder" },
      ];

      const result = allocateIncome(4_200_000, rules);

      expect(result).toEqual({
        lines: [
          { jarId: "nha-o", amount: 3_000_000 },
          { jarId: "an-uong", amount: 1_200_000 },
          { jarId: "di-lai", amount: 0 },
          { jarId: "tiet-kiem", amount: 0 },
          { jarId: "tang-truong", amount: 0 },
        ],
        shortfalls: [
          { jarId: "an-uong", missing: 800_000 },
          { jarId: "di-lai", missing: 1_000_000 },
        ],
        reachedGoalIds: [],
      });
      expect(sumLines(result.lines)).toBe(4_200_000);
    });

    it("thiếu tiền ngay từ dòng fixed đầu tiên", () => {
      const rules: AllocationRule[] = [
        { jarId: "nha-o", kind: "fixed", value: 5_000_000 },
        { jarId: "tang-truong", kind: "remainder" },
      ];

      const result = allocateIncome(1_500_000, rules);

      expect(result).toEqual({
        lines: [
          { jarId: "nha-o", amount: 1_500_000 },
          { jarId: "tang-truong", amount: 0 },
        ],
        shortfalls: [{ jarId: "nha-o", missing: 3_500_000 }],
        reachedGoalIds: [],
      });
      expect(sumLines(result.lines)).toBe(1_500_000);
    });

    it("tiền vừa khít tổng fixed thì không có shortfalls", () => {
      const rules: AllocationRule[] = [
        { jarId: "nha-o", kind: "fixed", value: 3_000_000 },
        { jarId: "an-uong", kind: "fixed", value: 2_000_000 },
        { jarId: "tiet-kiem", kind: "percent", value: 2000 },
        { jarId: "tang-truong", kind: "remainder" },
      ];

      const result = allocateIncome(5_000_000, rules);

      expect(result).toEqual({
        lines: [
          { jarId: "nha-o", amount: 3_000_000 },
          { jarId: "an-uong", amount: 2_000_000 },
          { jarId: "tiet-kiem", amount: 0 },
          { jarId: "tang-truong", amount: 0 },
        ],
        shortfalls: [],
        reachedGoalIds: [],
      });
      expect(sumLines(result.lines)).toBe(5_000_000);
    });
  });

  describe("bước 4: trích cho hũ mục tiêu (PRD §4.6)", () => {
    const baseRules: AllocationRule[] = [
      { jarId: "huong-thu", kind: "fixed", value: 1_400_000 },
      { jarId: "tang-truong", kind: "remainder" },
    ];

    it("trích đúng floor(X * feed_bps / 10000) từ hũ mẹ và giữ phần còn lại ở hũ mẹ", () => {
      const goals: AllocationGoalInput[] = [
        {
          jarId: "dong-ho",
          parentId: "huong-thu",
          feedBps: 4300, // 43% của 1.400.000 = 602.000
          target: 8_000_000,
          balance: 2_600_000,
        },
      ];

      const result = allocateIncome(5_000_000, baseRules, goals);

      expect(result).toEqual({
        lines: [
          { jarId: "huong-thu", amount: 798_000 },
          { jarId: "tang-truong", amount: 3_600_000 },
          { jarId: "dong-ho", amount: 602_000 },
        ],
        shortfalls: [],
        reachedGoalIds: [],
      });
      expect(sumLines(result.lines)).toBe(5_000_000);
    });

    it("gần đạt mục tiêu: chỉ nhận đúng phần thiếu (target - balance), phần thừa ở lại hũ mẹ và đánh dấu reached", () => {
      const goals: AllocationGoalInput[] = [
        {
          jarId: "dong-ho",
          parentId: "huong-thu",
          feedBps: 5000, // 50% của 1.400.000 = 700.000, nhưng chỉ thiếu 250.000
          target: 8_000_000,
          balance: 7_750_000,
        },
      ];

      const result = allocateIncome(5_000_000, baseRules, goals);

      expect(result).toEqual({
        lines: [
          { jarId: "huong-thu", amount: 1_150_000 },
          { jarId: "tang-truong", amount: 3_600_000 },
          { jarId: "dong-ho", amount: 250_000 },
        ],
        shortfalls: [],
        reachedGoalIds: ["dong-ho"],
      });
      expect(sumLines(result.lines)).toBe(5_000_000);
    });

    it("mục tiêu closed ngừng nhận; mục tiêu reached cũ đọc như chưa đóng theo room", () => {
      const goals: AllocationGoalInput[] = [
        {
          jarId: "dong-ho",
          parentId: "huong-thu",
          feedBps: 5000,
          target: 8_000_000,
          balance: 8_000_000,
          room: 0,
          status: "reached",
        },
        {
          jarId: "bao-hiem",
          parentId: "huong-thu",
          feedBps: 2000,
          target: 12_000_000,
          balance: 12_000_000,
          room: 500_000,
          status: "reached",
        },
        {
          jarId: "tai-nghe",
          parentId: "tang-truong",
          feedBps: 2000,
          target: 3_000_000,
          balance: 1_000_000,
          status: "closed",
        },
      ];

      const result = allocateIncome(5_000_000, baseRules, goals);

      // huong-thu gross = 1.4tr; bao-hiem lấy 20% = 280k (< room 500k); dong-ho room = 0; tai-nghe closed bỏ qua
      expect(result).toEqual({
        lines: [
          { jarId: "huong-thu", amount: 1_120_000 },
          { jarId: "tang-truong", amount: 3_600_000 },
          { jarId: "dong-ho", amount: 0 },
          { jarId: "bao-hiem", amount: 280_000 },
        ],
        shortfalls: [],
        reachedGoalIds: ["dong-ho"],
      });
      expect(sumLines(result.lines)).toBe(5_000_000);
    });

    it("nhiều mục tiêu trên cùng hũ mẹ tính theo X ban đầu của hũ mẹ và giữ tổng không vượt X", () => {
      const goals: AllocationGoalInput[] = [
        {
          jarId: "g1",
          parentId: "huong-thu",
          feedBps: 3333,
          target: 10_000_000,
          balance: 0,
        },
        {
          jarId: "g2",
          parentId: "huong-thu",
          feedBps: 6667,
          target: 10_000_000,
          balance: 0,
        },
      ];

      const result = allocateIncome(1_400_001, baseRules, goals);

      // X = 1.400.000
      // g1 = floor(1.400.000 * 3333 / 10000) = 466.620
      // g2 = floor(1.400.000 * 6667 / 10000) = 933.380
      expect(result.lines).toEqual([
        { jarId: "huong-thu", amount: 0 },
        { jarId: "tang-truong", amount: 1 },
        { jarId: "g1", amount: 466_620 },
        { jarId: "g2", amount: 933_380 },
      ]);
      expect(sumLines(result.lines)).toBe(1_400_001);
    });

    it("mục tiêu có hũ mẹ không nằm trong công thức thì không được thêm dòng", () => {
      const goals: AllocationGoalInput[] = [
        {
          jarId: "g-khac",
          parentId: "khong-co",
          feedBps: 5000,
          target: 5_000_000,
          balance: 0,
        },
      ];

      const result = allocateIncome(5_000_000, baseRules, goals);
      expect(result.lines).toEqual([
        { jarId: "huong-thu", amount: 1_400_000 },
        { jarId: "tang-truong", amount: 3_600_000 },
      ]);
    });
  });

  describe("làm tròn lẻ dồn về remainder và độ chính xác BigInt", () => {
    it("dồn toàn bộ phần lẻ floor từ percent về remainder", () => {
      const rules: AllocationRule[] = [
        { jarId: "a", kind: "percent", value: 3333 },
        { jarId: "b", kind: "percent", value: 3333 },
        { jarId: "c", kind: "percent", value: 3334 },
        { jarId: "rem", kind: "remainder" },
      ];

      const result = allocateIncome(100, rules);

      expect(result.lines).toEqual([
        { jarId: "a", amount: 33 },
        { jarId: "b", amount: 33 },
        { jarId: "c", amount: 33 },
        { jarId: "rem", amount: 1 },
      ]);
      expect(sumLines(result.lines)).toBe(100);
    });

    it("không mất độ chính xác khi nhân số nguyên lớn sát MAX_SAFE_INTEGER", () => {
      const amount = 9_007_199_254_740_989;
      const rules: AllocationRule[] = [
        { jarId: "p", kind: "percent", value: 9999 },
        { jarId: "rem", kind: "remainder" },
      ];

      const result = allocateIncome(amount, rules);

      expect(result.lines).toEqual([
        { jarId: "p", amount: 9_006_298_534_815_514 },
        { jarId: "rem", amount: 900_719_925_475 },
      ]);
      expect(sumLines(result.lines)).toBe(amount);
    });
  });

  describe("validate đầu vào bằng zod", () => {
    const validRules: AllocationRule[] = [{ jarId: "rem", kind: "remainder" }];

    it.each([
      ["0", 0],
      ["âm", -1000],
      ["thập phân", 1000.5],
      ["NaN", Number.NaN],
      ["Infinity", Number.POSITIVE_INFINITY],
      ["vượt MAX_SAFE_INTEGER", Number.MAX_SAFE_INTEGER + 1],
    ])(
      "throw JarsError VALIDATION khi amount không hợp lệ (%s)",
      (_label, badAmount) => {
        expect(() => allocateIncome(badAmount, validRules)).toThrowError(
          expect.objectContaining({ name: "JarsError", code: "VALIDATION" }),
        );
      },
    );

    it("throw JarsError VALIDATION khi không có remainder, có > 1 remainder hoặc trùng jarId", () => {
      for (const badRules of [
        [],
        [{ jarId: "a", kind: "fixed", value: 500_000 }],
        [
          { jarId: "r1", kind: "remainder" },
          { jarId: "r2", kind: "remainder" },
        ],
        [
          { jarId: "a", kind: "fixed", value: 100_000 },
          { jarId: "a", kind: "remainder" },
        ],
      ] as AllocationRule[][]) {
        try {
          allocateIncome(1_000_000, badRules);
          throw new Error("expected JarsError");
        } catch (err) {
          expect(err).toBeInstanceOf(JarsError);
          expect((err as JarsError).code).toBe("VALIDATION");
        }
      }
    });

    it("throw JarsError VALIDATION khi tổng feed_bps của một hũ mẹ vượt 10000", () => {
      try {
        allocateIncome(
          1_000_000,
          [{ jarId: "huong-thu", kind: "remainder" }],
          [
            {
              jarId: "g1",
              parentId: "huong-thu",
              feedBps: 6000,
              target: 1_000_000,
              balance: 0,
            },
            {
              jarId: "g2",
              parentId: "huong-thu",
              feedBps: 4001,
              target: 1_000_000,
              balance: 0,
            },
          ],
        );
        throw new Error("expected JarsError");
      } catch (err) {
        expect(err).toBeInstanceOf(JarsError);
        expect((err as JarsError).code).toBe("VALIDATION");
      }
    });
  });

  describe("mục tiêu số cố định mỗi tháng", () => {
    const rules: AllocationRule[] = [{ jarId: "me", kind: "remainder" }];

    it("cấp quota tháng, ưu tiên hạn gần và hũ mẹ giữ phần dư", () => {
      const result = allocateIncome(1_450_000, rules, [
        {
          jarId: "xa",
          parentId: "me",
          feedBps: null,
          feedMonthly: 1_000_000,
          monthReceived: 0,
          deadline: "2027-12-01",
          sortOrder: 1,
          target: 8_000_000,
          balance: 0,
        },
        {
          jarId: "gan",
          parentId: "me",
          feedBps: null,
          feedMonthly: 300_000,
          monthReceived: 0,
          deadline: "2027-06-01",
          sortOrder: 0,
          target: 8_000_000,
          balance: 0,
        },
      ]);
      expect(result.lines).toEqual([
        { jarId: "me", amount: 150_000 },
        { jarId: "gan", amount: 300_000 },
        { jarId: "xa", amount: 1_000_000 },
      ]);
    });

    it("không bù quota thiếu của tháng trước và không vượt target", () => {
      const result = allocateIncome(600_000, rules, [
        {
          jarId: "goal",
          parentId: "me",
          feedBps: null,
          feedMonthly: 1_000_000,
          monthReceived: 600_000,
          target: 2_050_000,
          balance: 2_000_000,
        },
      ]);
      expect(result.lines).toEqual([
        { jarId: "me", amount: 550_000 },
        { jarId: "goal", amount: 50_000 },
      ]);
    });
  });
});
