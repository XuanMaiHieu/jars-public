import { describe, expect, it } from "vitest";
import {
  applyKeypadKey,
  KEYPAD_KEYS,
  KEYPAD_MAX_LENGTH,
  normalizeDigits,
} from "./keypad-logic";

function press(start: string, ...keys: Parameters<typeof applyKeypadKey>[1][]) {
  return keys.reduce((v, k) => applyKeypadKey(v, k), start);
}

describe("normalizeDigits", () => {
  it("strips non-digits and leading zeros, empty becomes 0", () => {
    expect(normalizeDigits("")).toBe("0");
    expect(normalizeDigits("0007")).toBe("7");
    expect(normalizeDigits("1.234")).toBe("1234");
    expect(normalizeDigits("000")).toBe("0");
  });
});

describe("applyKeypadKey", () => {
  it("has 12 keys in grid order", () => {
    expect(KEYPAD_KEYS).toHaveLength(12);
    expect(KEYPAD_KEYS[9]).toBe("000");
    expect(KEYPAD_KEYS[11]).toBe("backspace");
  });

  it("types digits and replaces the initial 0", () => {
    expect(press("0", "2", "8", "0", "0", "0")).toBe("28000");
  });

  it("ignores 0 and 000 while the value is empty (no leading zeros)", () => {
    expect(press("0", "0")).toBe("0");
    expect(press("0", "000")).toBe("0");
    expect(press("0", "000", "5")).toBe("5");
  });

  it("appends 000 to an existing amount", () => {
    expect(press("5", "000")).toBe("5000");
    expect(press("28", "000")).toBe("28000");
  });

  it("backspace removes the last digit and falls back to 0", () => {
    expect(press("28000", "backspace")).toBe("2800");
    expect(press("5", "backspace")).toBe("0");
    expect(press("0", "backspace")).toBe("0");
  });

  it("keeps the value when a press would exceed max length", () => {
    const full = "9".repeat(KEYPAD_MAX_LENGTH);
    expect(press(full, "1")).toBe(full);
    const eleven = "1".repeat(KEYPAD_MAX_LENGTH - 1);
    expect(press(eleven, "000")).toBe(eleven); // 14 chữ số > 12 → bỏ qua
    expect(press(eleven, "5")).toBe(`${eleven}5`); // đúng 12 chữ số
  });

  it("honours a custom max length", () => {
    expect(applyKeypadKey("123", "4", 3)).toBe("123");
    expect(applyKeypadKey("12", "4", 3)).toBe("124");
  });

  it("normalises a dirty incoming value", () => {
    expect(applyKeypadKey("007", "1")).toBe("71");
  });

  it("max-length value is a safe integer", () => {
    expect(Number.isSafeInteger(Number("9".repeat(KEYPAD_MAX_LENGTH)))).toBe(
      true,
    );
  });
});
