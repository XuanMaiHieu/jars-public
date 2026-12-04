import { describe, expect, it } from "vitest";
import { missingIncomeSourceMonths } from "./jar-detail-income-logic";

describe("missingIncomeSourceMonths", () => {
  it("chọn tháng khoản Thu nguồn còn thiếu, theo tháng VN và không lặp", () => {
    expect(
      missingIncomeSourceMonths(
        [
          {
            kind: "allocate",
            sourceTxId: "old-income",
            occurredAt: "2026-10-31T16:30:00Z",
          },
          {
            kind: "allocate",
            sourceTxId: "same-month",
            occurredAt: "2026-11-10T09:00:00+07:00",
          },
          {
            kind: "allocate",
            sourceTxId: "old-income",
            occurredAt: "2026-10-31T16:30:00Z",
          },
          {
            kind: "transfer",
            sourceTxId: "ignored",
            occurredAt: "2026-09-01T09:00:00+07:00",
          },
        ],
        "2026-11",
        [{ id: "same-month" }],
      ),
    ).toEqual(["2026-10"]);
  });
});
