import { describe, expect, it } from "vitest";
import { categoryNameKey, normalizeCategoryName } from "./category-name";
import {
  categoryInputSchema,
  categoryPatchSchema,
  transactionInputSchema,
  transactionPatchSchema,
} from "./schemas";

const UUID = "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b";
const AT = "2026-11-14T08:56:00+07:00";

const txn = (over: Record<string, unknown> = {}) => ({
  occurredAt: AT,
  categoryId: UUID,
  amount: 28000,
  note: "cafe",
  ...over,
});

describe("transactionInputSchema", () => {
  it("accepts a valid input", () => {
    expect(transactionInputSchema.parse(txn())).toEqual(txn());
  });

  it.each([
    ["1.5", 1.5],
    ["0", 0],
    ["-1", -1],
    ["unsafe int", Number.MAX_SAFE_INTEGER + 1],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["string", "28000"],
  ])("rejects amount %s", (_label, amount) => {
    expect(transactionInputSchema.safeParse(txn({ amount })).success).toBe(
      false,
    );
  });

  it("accepts the largest safe integer", () => {
    expect(
      transactionInputSchema.safeParse(txn({ amount: Number.MAX_SAFE_INTEGER }))
        .success,
    ).toBe(true);
  });

  it.each([
    ["offset +07:00", "2026-11-14T08:56:00+07:00", true],
    ["Z", "2026-11-14T01:56:00Z", true],
    ["millis + offset", "2026-11-14T08:56:00.123+07:00", true],
    ["no offset", "2026-11-14T08:56:00", false],
    ["date only", "2026-11-14", false],
    ["legacy", "08:56 14/11/26", false],
    ["month 13", "2026-13-14T08:56:00+07:00", false],
  ])("occurredAt %s", (_label, occurredAt, ok) => {
    expect(transactionInputSchema.safeParse(txn({ occurredAt })).success).toBe(
      ok,
    );
  });

  it("rejects a non-uuid categoryId", () => {
    expect(
      transactionInputSchema.safeParse(txn({ categoryId: "abc" })).success,
    ).toBe(false);
  });

  describe("note", () => {
    it("trims", () => {
      expect(transactionInputSchema.parse(txn({ note: "  Cafe " })).note).toBe(
        "Cafe",
      );
    });
    it.each([
      ["", ""],
      ["blank", "   "],
      ["null", null],
      ["undefined", undefined],
    ])("empty (%s) becomes null", (_l, note) => {
      expect(transactionInputSchema.parse(txn({ note })).note).toBeNull();
    });
    it("accepts exactly 500 chars, rejects 501", () => {
      expect(
        transactionInputSchema.safeParse(txn({ note: "a".repeat(500) }))
          .success,
      ).toBe(true);
      expect(
        transactionInputSchema.safeParse(txn({ note: "a".repeat(501) }))
          .success,
      ).toBe(false);
    });
    it("counts length after trimming", () => {
      expect(
        transactionInputSchema.safeParse(txn({ note: ` ${"a".repeat(500)} ` }))
          .success,
      ).toBe(true);
    });
  });

  it("missing note key becomes null", () => {
    const { note: _n, ...rest } = txn();
    expect(transactionInputSchema.parse(rest).note).toBeNull();
  });
});

describe("transactionPatchSchema", () => {
  it("allows partial and keeps absent keys absent", () => {
    expect(transactionPatchSchema.parse({ amount: 5 })).toEqual({ amount: 5 });
    expect(transactionPatchSchema.parse({})).toEqual({});
  });
  it("still validates provided fields", () => {
    expect(transactionPatchSchema.safeParse({ amount: 0 }).success).toBe(false);
  });
  it("explicit null note clears the note", () => {
    expect(transactionPatchSchema.parse({ note: null })).toEqual({
      note: null,
    });
  });
});

describe("categoryInputSchema", () => {
  const cat = (over: Record<string, unknown> = {}) => ({
    name: "Ăn uống",
    type: "expense",
    icon: "restaurant_2",
    color: "#A1b2C3",
    ...over,
  });

  it("accepts a valid input", () => {
    expect(categoryInputSchema.parse(cat())).toEqual(cat());
  });

  it("defaults icon/color to null", () => {
    expect(
      categoryInputSchema.parse({ name: "Lương", type: "income" }),
    ).toEqual({ name: "Lương", type: "income", icon: null, color: null });
  });

  it("trims name", () => {
    expect(categoryInputSchema.parse(cat({ name: "  Cafe " })).name).toBe(
      "Cafe",
    );
  });

  it("NFD name is normalized to NFC", () => {
    const nfd = "Ăn".normalize("NFD");
    const nfc = "Ăn".normalize("NFC");
    expect(nfd).not.toBe(nfc);
    expect(categoryInputSchema.parse(cat({ name: nfd })).name).toBe(nfc);
  });

  it.each([
    ["empty", ""],
    ["blank", "   "],
    ["41 chars", "a".repeat(41)],
  ])("rejects name %s", (_l, name) => {
    expect(categoryInputSchema.safeParse(cat({ name })).success).toBe(false);
  });

  it("accepts 1 and 40 char names", () => {
    expect(categoryInputSchema.safeParse(cat({ name: "a" })).success).toBe(
      true,
    );
    expect(
      categoryInputSchema.safeParse(cat({ name: "a".repeat(40) })).success,
    ).toBe(true);
  });

  it("40 chars is measured after trim", () => {
    expect(
      categoryInputSchema.safeParse(cat({ name: ` ${"a".repeat(40)} ` }))
        .success,
    ).toBe(true);
  });

  it("rejects an unknown type", () => {
    expect(categoryInputSchema.safeParse(cat({ type: "saving" })).success).toBe(
      false,
    );
  });

  it.each([
    ["Upper", false],
    ["with-dash", false],
    ["with space", false],
    ["", false],
    ["ok_123", true],
  ])("icon %j valid=%s", (icon, ok) => {
    expect(categoryInputSchema.safeParse(cat({ icon })).success).toBe(ok);
  });

  it.each([
    ["#FFFFFF", true],
    ["#a1b2c3", true],
    ["FFFFFF", false],
    ["#FFF", false],
    ["#GGGGGG", false],
    ["#FFFFFFFF", false],
  ])("color %j valid=%s", (color, ok) => {
    expect(categoryInputSchema.safeParse(cat({ color })).success).toBe(ok);
  });

  it("patch is partial", () => {
    expect(categoryPatchSchema.parse({ name: " X " })).toEqual({ name: "X" });
    expect(categoryPatchSchema.safeParse({ type: "bad" }).success).toBe(false);
  });
});

describe("category name helpers", () => {
  it("normalizeCategoryName trims and applies NFC", () => {
    expect(normalizeCategoryName("  Ăn".normalize("NFD"))).toBe("Ăn");
  });
  it("categoryNameKey ignores case, outer whitespace and NFD/NFC", () => {
    expect(categoryNameKey("Cafe")).toBe(categoryNameKey(" cafe"));
    expect(categoryNameKey("Ăn".normalize("NFD"))).toBe(
      categoryNameKey("ăn".normalize("NFC")),
    );
  });
  it("different names have different keys", () => {
    expect(categoryNameKey("Cafe")).not.toBe(categoryNameKey("Cafe 2"));
  });
});
