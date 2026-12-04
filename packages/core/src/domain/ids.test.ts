import { v5 as uuidv5, validate, version } from "uuid";
import { describe, expect, it } from "vitest";
import {
  assetPriceId,
  budgetAmountId,
  goalCycleSkipMarkId,
  JAR_NAMESPACE,
  jarAllocationEntryId,
  jarCategoryId,
  jarOverrideId,
} from "./ids";

const B1 = "0b6c8a52-6f3e-4c1a-9a51-1f0d3d6c2a11";
const B2 = "5d1e2f43-1a2b-4c3d-8e4f-5a6b7c8d9e0f";

describe("budgetAmountId", () => {
  it("is a stable v5 uuid per (budget, effective_from)", () => {
    const id = budgetAmountId(B1, "2026-11-01");
    expect(validate(id)).toBe(true);
    expect(version(id)).toBe(5);
    expect(budgetAmountId(B1, "2026-11-01")).toBe(id);
  });

  it("differs when the budget or the period differs", () => {
    const id = budgetAmountId(B1, "2026-11-01");
    expect(budgetAmountId(B1, "2026-12-01")).not.toBe(id);
    expect(budgetAmountId(B2, "2026-11-01")).not.toBe(id);
  });
});

describe("jar ids (ADR 20)", () => {
  it("are stable v5 uuids, pinned so the namespace never changes", () => {
    for (const id of [
      jarCategoryId(B1),
      jarOverrideId(B1),
      jarAllocationEntryId(B1, B2),
    ]) {
      expect(validate(id)).toBe(true);
      expect(version(id)).toBe(5);
    }
    expect(jarCategoryId(B1)).toBe("270b5d2d-a63d-5f42-ad4e-f723b5ec4a5d");
    expect(jarOverrideId(B1)).toBe("acfb4fbb-b29c-51ca-8e13-82255e806ecf");
    expect(jarAllocationEntryId(B1, B2)).toBe(
      "93c71ed6-602b-5c37-8b23-1c5a62e023b1",
    );
  });

  it("differ per input and between kinds of row", () => {
    expect(jarCategoryId(B2)).not.toBe(jarCategoryId(B1));
    expect(jarOverrideId(B2)).not.toBe(jarOverrideId(B1));
    expect(jarCategoryId(B1)).not.toBe(jarOverrideId(B1));
    // (income, jar) is ordered: swapping them is another row
    expect(jarAllocationEntryId(B2, B1)).not.toBe(jarAllocationEntryId(B1, B2));
    expect(jarAllocationEntryId(B1, B1)).not.toBe(jarAllocationEntryId(B1, B2));
  });
});

describe("assetPriceId (ADR 21)", () => {
  it("is a stable v5 uuid per (provider, product, date); pinned so the namespace never changes", () => {
    const id = assetPriceId("phuquy", "ring", "2026-12-01");
    expect(validate(id)).toBe(true);
    expect(version(id)).toBe(5);
    expect(id).toBe("86451c3f-44d2-5d4a-b599-3860c3100ad6");
    expect(assetPriceId("phuquy", "ring", "2026-12-01")).toBe(id);
  });
  it("differs per shop, product and day", () => {
    const id = assetPriceId("phuquy", "ring", "2026-12-01");
    expect(assetPriceId("pnj", "ring", "2026-12-01")).not.toBe(id);
    expect(assetPriceId("phuquy", "sjc", "2026-12-01")).not.toBe(id);
    expect(assetPriceId("phuquy", "ring", "2026-12-02")).not.toBe(id);
  });
});

describe("goalCycleSkipMarkId (ADR 25)", () => {
  it("là uuid v5 ổn định theo (hũ, mốc kỳ, hạn kỳ) trong JAR_NAMESPACE", () => {
    const id = goalCycleSkipMarkId(B1, "2026-12-01", "2027-03-01");
    expect(validate(id)).toBe(true);
    expect(version(id)).toBe(5);
    expect(id).toBe(
      uuidv5(`goal-skip:${B1}:2026-12-01:2027-03-01`, JAR_NAMESPACE),
    );
  });
  it("khác nhau theo hũ, mốc kỳ và hạn kỳ", () => {
    const id = goalCycleSkipMarkId(B1, "2026-12-01", "2027-03-01");
    expect(goalCycleSkipMarkId(B2, "2026-12-01", "2027-03-01")).not.toBe(id);
    expect(goalCycleSkipMarkId(B1, "2026-12-02", "2027-03-01")).not.toBe(id);
    expect(goalCycleSkipMarkId(B1, "2026-12-01", "2027-03-02")).not.toBe(id);
  });
});
