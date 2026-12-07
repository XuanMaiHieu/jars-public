import { describe, expect, it } from "vitest";
import {
  type HoldingLike,
  heldPairKeys,
  heldPhuQuyGoldProducts,
  isPairHeld,
} from "./price-retention";

function holding(overrides: Partial<HoldingLike> = {}): HoldingLike {
  return {
    asset: "gold",
    provider: "phuquy",
    product: "ring",
    heldMilli: 1_000,
    deletedAt: null,
    ...overrides,
  };
}

describe("price-retention", () => {
  it("nhận diện đúng cặp đang nắm giữ khi heldMilli > 0 và chưa xoá mềm", () => {
    const positions = [
      holding({ provider: "phuquy", product: "ring", heldMilli: 500 }),
      holding({
        asset: "silver",
        provider: "ancarat",
        product: "silver_1kg",
        heldMilli: 1_000,
      }),
    ];

    expect([...heldPairKeys(positions)]).toEqual([
      "phuquy:ring",
      "ancarat:silver_1kg",
    ]);
    expect(isPairHeld(positions, { provider: "phuquy", product: "ring" })).toBe(
      true,
    );
    expect(isPairHeld(positions, { provider: "pnj", product: "sjc" })).toBe(
      false,
    );
  });

  it("loại bỏ vị thế đã bán hết (heldMilli = 0) và vị thế đã xoá mềm", () => {
    const positions = [
      holding({ provider: "phuquy", product: "ring", heldMilli: 0 }),
      holding({
        provider: "pnj",
        product: "sjc",
        heldMilli: 2_000,
        deletedAt: "2026-12-01T00:00:00Z",
      }),
    ];

    expect(heldPairKeys(positions).size).toBe(0);
    expect(isPairHeld(positions, { provider: "phuquy", product: "ring" })).toBe(
      false,
    );
    expect(isPairHeld(positions, { provider: "pnj", product: "sjc" })).toBe(
      false,
    );
  });

  it("lọc đúng danh sách product vàng Phú Quý đang nắm giữ, bỏ bạc, bỏ tiệm khác và bỏ trùng", () => {
    const positions = [
      holding({ asset: "gold", provider: "phuquy", product: "sjc" }),
      holding({ asset: "gold", provider: "phuquy", product: "ring" }),
      holding({ asset: "gold", provider: "phuquy", product: "ring" }),
      holding({
        asset: "silver",
        provider: "phuquy",
        product: "silver_1kg",
      }),
      holding({ asset: "gold", provider: "pnj", product: "ring" }),
      holding({
        asset: "gold",
        provider: "phuquy",
        product: "sjc",
        heldMilli: 0,
      }),
    ];

    expect(heldPhuQuyGoldProducts(positions)).toEqual(["ring", "sjc"]);
  });
});
