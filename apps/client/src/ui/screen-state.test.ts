import { describe, expect, it } from "vitest";
import { screenState } from "./screen-state";

describe("screenState", () => {
  it("returns loading while pending", () => {
    expect(
      screenState({ isPending: true, isError: false, data: undefined }),
    ).toBe("loading");
  });

  it("returns loading while retrying after an error with no cached data", () => {
    expect(
      screenState({
        isPending: false,
        isError: true,
        isFetching: true,
        data: undefined,
      }),
    ).toBe("loading");
  });

  it("returns error when failed or data is missing", () => {
    expect(
      screenState({ isPending: false, isError: true, data: undefined }),
    ).toBe("error");
    // refetch lỗi khi đã có dữ liệu cũ → giữ dữ liệu
    expect(screenState({ isPending: false, isError: true, data: [1] })).toBe(
      "ready",
    );
    expect(screenState({ isPending: false, isError: true, data: [] })).toBe(
      "empty",
    );
    expect(
      screenState({ isPending: false, isError: false, data: undefined }),
    ).toBe("error");
  });

  it("returns empty for empty array by default or custom predicate/boolean", () => {
    expect(screenState({ isPending: false, isError: false, data: [] })).toBe(
      "empty",
    );
    expect(
      screenState({
        isPending: false,
        isError: false,
        data: { items: [] },
        isEmpty: (d) => d.items.length === 0,
      }),
    ).toBe("empty");
    expect(
      screenState({
        isPending: false,
        isError: false,
        data: { ok: true },
        isEmpty: true,
      }),
    ).toBe("empty");
  });

  it("returns ready when data is present and non-empty (even during background refetch)", () => {
    expect(
      screenState({
        isPending: false,
        isError: false,
        isFetching: true,
        data: ["a"],
      }),
    ).toBe("ready");
    expect(
      screenState({
        isPending: false,
        isError: false,
        data: { items: [1] },
        isEmpty: (d) => d.items.length === 0,
      }),
    ).toBe("ready");
  });
});
