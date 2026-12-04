import { describe, expect, it, vi } from "vitest";
import { runPostSaveHooks } from "./post-save-logic";

describe("hậu lưu khoản chi", () => {
  it("không bật banner gợi ý khoản cố định sau khi lưu khoản chi", async () => {
    const previewAllocation = vi.fn();

    await runPostSaveHooks({
      service: { previewAllocation },
      savedId: "tx-1",
      type: "expense",
      amount: 3_000_000,
      categoryId: "cat-1",
      jarName: "Thiết yếu",
    });

    expect(previewAllocation).not.toHaveBeenCalled();
  });
});
