import { describe, expect, it } from "vitest";
import {
  dayOffset,
  formatChip,
  shiftVnDateTime,
  withDateOf,
} from "./datetime-logic";
import {
  categoriesOfType,
  type FormState,
  filterByName,
  formStateFromTransaction,
  gridCategories,
  initialFormState,
  switchType,
  toTransactionInput,
  validateForm,
} from "./form-logic";

const NOW = "2026-11-15T08:56:00+07:00";
const CAT_A = "11111111-1111-4111-8111-111111111111";
const CAT_B = "22222222-2222-4222-8222-222222222222";
const cats = [
  { id: CAT_A, type: "expense" as const, sortOrder: 1, name: "Đồ uống" },
  { id: CAT_B, type: "income" as const, sortOrder: 0, name: "Lương IT" },
];

function filled(over: Partial<FormState> = {}): FormState {
  return {
    ...initialFormState(NOW),
    digits: "28000",
    categoryId: CAT_A,
    ...over,
  };
}

describe("validateForm", () => {
  it("flags empty amount and missing category", () => {
    const e = validateForm(initialFormState(NOW));
    expect(e.amount).toBe("Nhập số tiền lớn hơn 0.");
    expect(e.category).toBe("Chọn danh mục.");
  });
  it("accepts a valid form and a 12-digit amount", () => {
    expect(validateForm(filled())).toEqual({});
    expect(validateForm(filled({ digits: "999999999999" }))).toEqual({});
  });
  it("rejects note over 500 chars", () => {
    expect(validateForm(filled({ note: "x".repeat(501) })).note).toMatch(/500/);
    expect(
      validateForm(filled({ note: "x".repeat(500) })).note,
    ).toBeUndefined();
  });
});

describe("toTransactionInput", () => {
  it("returns null when invalid", () => {
    expect(toTransactionInput(initialFormState(NOW))).toBeNull();
  });
  it("builds integer amount, trimmed note, null for blank", () => {
    expect(toTransactionInput(filled({ note: "  Monster " }))).toEqual({
      occurredAt: NOW,
      categoryId: CAT_A,
      amount: 28000,
      note: "Monster",
    });
    expect(toTransactionInput(filled({ note: "   " }))?.note).toBeNull();
  });
});

describe("switchType", () => {
  it("clears an incompatible category", () => {
    const next = switchType(filled(), "income", cats);
    expect(next.type).toBe("income");
    expect(next.categoryId).toBeNull();
  });
  it("keeps a compatible category and is a no-op for the same type", () => {
    const s = filled({ type: "income", categoryId: CAT_B });
    expect(switchType(s, "income", cats)).toBe(s);
    expect(switchType(filled(), "expense", cats).categoryId).toBe(CAT_A);
  });
  it("clears a category that no longer exists", () => {
    expect(switchType(filled(), "income", []).categoryId).toBeNull();
  });
});

describe("grid / picker helpers", () => {
  const many = Array.from({ length: 12 }, (_, i) => ({
    id: `c${i}`,
    type: "expense" as const,
    sortOrder: 12 - i,
    name: `Mục ${i}`,
  }));
  it("sorts by sortOrder and caps at 8", () => {
    const sorted = categoriesOfType(many, "expense");
    expect(sorted[0]?.id).toBe("c11");
    expect(gridCategories(sorted, null)).toHaveLength(8);
  });
  it("shows an out-of-top selection in the last slot", () => {
    const sorted = categoriesOfType(many, "expense");
    const g = gridCategories(sorted, "c0");
    expect(g).toHaveLength(8);
    expect(g.at(-1)?.id).toBe("c0");
  });
  it("filters ignoring case and Vietnamese diacritics", () => {
    const list = [{ name: "Đồ uống" }, { name: "Ăn sáng" }, { name: "Xăng" }];
    expect(filterByName(list, "do uong")).toEqual([{ name: "Đồ uống" }]);
    expect(filterByName(list, "AN")).toHaveLength(2);
    expect(filterByName(list, "  ")).toHaveLength(3);
  });
});

describe("edit payloads", () => {
  const tx = {
    occurredAt: "2026-11-10T15:07:00.000Z",
    categoryId: CAT_A,
    amount: 5_000_000,
    note: "Chị A",
  };
  it("prefills form state from a transaction", () => {
    const s = formStateFromTransaction(tx, "expense", () => NOW);
    expect(s).toMatchObject({
      digits: "5000000",
      categoryId: CAT_A,
      note: "Chị A",
      occurredAt: NOW,
    });
    expect(
      formStateFromTransaction({ ...tx, note: null }, "expense", () => NOW)
        .note,
    ).toBe("");
  });
});

describe("datetime logic", () => {
  it("shifts across day, month and year boundaries", () => {
    expect(shiftVnDateTime("2026-11-30T23:30:00+07:00", { minutes: 45 })).toBe(
      "2026-12-01T00:15:00+07:00",
    );
    expect(shiftVnDateTime("2026-01-01T00:10:00+07:00", { minutes: -20 })).toBe(
      "2025-12-31T23:50:00+07:00",
    );
  });
  it("clamps the day when changing month/year", () => {
    expect(shiftVnDateTime("2026-01-31T10:00:00+07:00", { months: 1 })).toBe(
      "2026-02-28T10:00:00+07:00",
    );
    expect(shiftVnDateTime("2024-02-29T10:00:00+07:00", { years: 1 })).toBe(
      "2025-02-28T10:00:00+07:00",
    );
  });
  it("sets the date while keeping the time", () => {
    expect(withDateOf("2026-11-10T22:07:00+07:00", NOW)).toBe(
      "2026-11-15T22:07:00+07:00",
    );
  });
  it("formats the chip relative to now", () => {
    expect(formatChip(NOW, NOW)).toBe("Hôm nay, 08:56");
    expect(formatChip("2026-11-14T21:00:00+07:00", NOW)).toBe("Hôm qua, 21:00");
    expect(formatChip("2026-11-10T22:07:00+07:00", NOW)).toBe(
      "10/11/2026, 22:07",
    );
    expect(dayOffset("2026-11-16T00:00:00+07:00", NOW)).toBe(1);
  });
});
