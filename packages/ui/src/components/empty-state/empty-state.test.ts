import { describe, expect, it } from "vitest";
import { resolveEmptyStateTone } from "./empty-state-logic";

describe("resolveEmptyStateTone", () => {
  it("defaults to accent icon without alert role", () => {
    expect(resolveEmptyStateTone()).toEqual({
      iconColor: "acc",
      accessibilityRole: undefined,
    });
    expect(resolveEmptyStateTone("default")).toEqual({
      iconColor: "acc",
      accessibilityRole: undefined,
    });
  });

  it("uses error icon color and alert role for error tone", () => {
    expect(resolveEmptyStateTone("error")).toEqual({
      iconColor: "err",
      accessibilityRole: "alert",
    });
  });
});
