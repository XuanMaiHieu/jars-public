import { describe, expect, it } from "vitest";
import {
  budgetInputSchema,
  budgetPatchSchema,
  budgetShapeIssues,
  dateSchema,
  loanConversionInputSchema,
  loanEntryInputSchema,
  loanEntryPatchSchema,
  loanInputSchema,
  loanSettleSchema,
} from "./schemas";

const A = "0b6c8a52-6f3e-4c1a-9a51-1f0d3d6c2a11";
const B = "5d1e2f43-1a2b-4c3d-8e4f-5a6b7c8d9e0f";

const base = {
  name: "  Ăn uống ",
  period: "month",
  scope: "include",
  categoryIds: [B, A, B],
  startDate: "2026-11-01",
  amount: 950_000,
} as const;

describe("dateSchema", () => {
  it("accepts real dates only", () => {
    expect(dateSchema.safeParse("2026-11-17").success).toBe(true);
    expect(dateSchema.safeParse("2028-02-29").success).toBe(true);
    expect(dateSchema.safeParse("2026-02-29").success).toBe(false);
    expect(dateSchema.safeParse("2026-13-01").success).toBe(false);
    expect(dateSchema.safeParse("17/11/2026").success).toBe(false);
  });
});

describe("budgetInputSchema", () => {
  it("trims the name, dedupes + sorts category ids, applies defaults", () => {
    const b = budgetInputSchema.parse(base);
    expect(b.name).toBe("Ăn uống");
    expect(b.categoryIds).toEqual([A, B]);
    expect(b.rollover).toBe("none");
    expect(b.alertPct).toBe(80);
    expect(b.endDate).toBeNull();
    expect(b.icon).toBeNull();
  });

  it("requires categories unless scope is all", () => {
    expect(
      budgetInputSchema.safeParse({ ...base, categoryIds: [] }).success,
    ).toBe(false);
    expect(
      budgetInputSchema.safeParse({
        ...base,
        scope: "exclude",
        categoryIds: [],
      }).success,
    ).toBe(false);
    expect(
      budgetInputSchema.safeParse({ ...base, scope: "all", categoryIds: [] })
        .success,
    ).toBe(true);
  });

  it("custom needs an end date not before the start", () => {
    expect(
      budgetInputSchema.safeParse({ ...base, period: "custom" }).success,
    ).toBe(false);
    expect(
      budgetInputSchema.safeParse({
        ...base,
        period: "custom",
        startDate: "2027-01-20",
        endDate: "2027-01-10",
      }).success,
    ).toBe(false);
    expect(
      budgetInputSchema.safeParse({
        ...base,
        period: "custom",
        startDate: "2027-01-20",
        endDate: "2027-02-20",
      }).success,
    ).toBe(true);
  });

  it("rejects non-integer, zero amounts and out-of-range alert", () => {
    expect(budgetInputSchema.safeParse({ ...base, amount: 1.5 }).success).toBe(
      false,
    );
    expect(budgetInputSchema.safeParse({ ...base, amount: 0 }).success).toBe(
      false,
    );
    expect(budgetInputSchema.safeParse({ ...base, alertPct: 0 }).success).toBe(
      false,
    );
    expect(
      budgetInputSchema.safeParse({ ...base, alertPct: 101 }).success,
    ).toBe(false);
  });
});

describe("budgetPatchSchema / budgetShapeIssues", () => {
  it("keeps absent keys absent", () => {
    expect(budgetPatchSchema.parse({ amount: 1_200_000 })).toEqual({
      amount: 1_200_000,
    });
    expect(
      budgetPatchSchema.parse({ amount: 1_200_000, amountFrom: "next" })
        .amountFrom,
    ).toBe("next");
    expect(
      budgetPatchSchema.safeParse({ amountFrom: "previous" }).success,
    ).toBe(false);
  });

  it("checks the merged shape", () => {
    expect(
      budgetShapeIssues({ scope: "include", categoryIds: [] }),
    ).toHaveLength(1);
    expect(
      budgetShapeIssues({ scope: "all", categoryIds: [], period: "month" }),
    ).toEqual([]);
    expect(budgetShapeIssues({ period: "custom", endDate: null })).toHaveLength(
      1,
    );
  });
});

describe("loan schemas", () => {
  const loan = {
    direction: "lend",
    person: " Chị A ",
    amount: 5_000_000,
    occurredAt: "2026-11-10T22:07:00+07:00",
    dueDate: "2026-11-20",
  } as const;

  it("normalises the person and defaults note to null", () => {
    const l = loanInputSchema.parse(loan);
    expect(l.person).toBe("Chị A");
    expect(l.note).toBeNull();
    expect(loanInputSchema.parse({ ...loan, dueDate: undefined }).dueDate).toBe(
      null,
    );
  });

  it("rejects empty person, bad direction, bad amount", () => {
    expect(loanInputSchema.safeParse({ ...loan, person: "  " }).success).toBe(
      false,
    );
    expect(
      loanInputSchema.safeParse({ ...loan, direction: "give" }).success,
    ).toBe(false);
    expect(loanInputSchema.safeParse({ ...loan, amount: -1 }).success).toBe(
      false,
    );
  });

  it("entries are principal or repayment only; forgive goes through settle", () => {
    const e = {
      amount: 1_000_000,
      occurredAt: "2026-11-18T09:00:00+07:00",
    };
    expect(
      loanEntryInputSchema.safeParse({ ...e, kind: "repayment" }).success,
    ).toBe(true);
    expect(
      loanEntryInputSchema.safeParse({ ...e, kind: "forgive" }).success,
    ).toBe(false);
    expect(
      loanSettleSchema.safeParse({ mode: "forgive", occurredAt: e.occurredAt })
        .success,
    ).toBe(true);
  });

  it("conversion needs at least one item", () => {
    expect(loanConversionInputSchema.safeParse({ items: [] }).success).toBe(
      false,
    );
    expect(
      loanConversionInputSchema.safeParse({
        items: [{ transactionId: A, person: "Chị A" }],
      }).data?.items[0]?.dueDate,
    ).toBeNull();
  });
});

describe("loanEntryPatchSchema", () => {
  it("allows amount/date/note only and keeps absent keys absent", () => {
    expect(loanEntryPatchSchema.parse({ amount: 2_000_000 })).toEqual({
      amount: 2_000_000,
    });
    expect(loanEntryPatchSchema.parse({ kind: "forgive" })).toEqual({});
    expect(loanEntryPatchSchema.safeParse({ amount: 0 }).success).toBe(false);
  });
});
