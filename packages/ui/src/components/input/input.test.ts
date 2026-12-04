import { describe, expect, it } from "vitest";
import { getColors, radius } from "../../tokens";
import { getFieldStyles } from "./field-styles";

const dark = getColors("dark");
const light = getColors("light");

describe("field-styles", () => {
  it("uses default border and label when idle", () => {
    const res = getFieldStyles(
      { hasError: false, focused: false, disabled: false },
      dark,
    );
    expect(res.labelColor).toBe(dark.tx2);
    expect(res.control.borderRadius).toBe(radius.input);
    expect(res.control.borderRadius).toBe(12);
    expect(res.control.borderColor).toBe(dark.bd);
    expect(res.control.backgroundColor).toBe(dark.s2);
    expect(res.control.color).toBe(dark.tx);
    expect(res.borderWidth).toBe(1);
  });

  it("highlights accent border on focus when not in error", () => {
    const res = getFieldStyles(
      { hasError: false, focused: true, disabled: false },
      light,
    );
    expect(res.control.borderColor).toBe(light.acc);
    expect(res.borderWidth).toBe(1);
  });

  it("prioritizes error border (1.5px) and error label even when focused", () => {
    const res = getFieldStyles(
      { hasError: true, focused: true, disabled: false },
      dark,
    );
    expect(res.labelColor).toBe(dark.err);
    expect(res.control.borderColor).toBe(dark.err);
    expect(res.borderWidth).toBe(1.5);
    expect(res.control.borderWidth).toBe(1.5);
  });

  it("dims control and ignores focus border when disabled", () => {
    const res = getFieldStyles(
      { hasError: false, focused: true, disabled: true },
      dark,
    );
    expect(res.labelColor).toBe(dark.tx3);
    expect(res.control.backgroundColor).toBe(dark.s3);
    expect(res.control.borderColor).toBe(dark.bd);
    expect(res.control.color).toBe(dark.tx3);
    expect(res.control.opacity).toBe(0.6);
  });

  it("applies textAlign to control style when provided", () => {
    const def = getFieldStyles(
      { hasError: false, focused: false, disabled: false },
      dark,
    );
    expect(def.control.textAlign).toBeUndefined();
    const right = getFieldStyles(
      { hasError: false, focused: false, disabled: false, textAlign: "right" },
      dark,
    );
    expect(right.control.textAlign).toBe("right");
  });
});
