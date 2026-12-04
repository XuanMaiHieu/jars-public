import { describe, expect, it } from "vitest";
import {
  formatSignedDigits,
  groupDigits,
  MINUS_SIGN,
  signFor,
} from "./amount-format";

describe("groupDigits", () => {
  it("groups thousands with dots", () => {
    expect(groupDigits("0")).toBe("0");
    expect(groupDigits("999")).toBe("999");
    expect(groupDigits("1000")).toBe("1.000");
    expect(groupDigits("28000")).toBe("28.000");
    expect(groupDigits("13083000")).toBe("13.083.000");
    expect(groupDigits("999999999999")).toBe("999.999.999.999");
  });

  it("normalises empty / leading-zero input", () => {
    expect(groupDigits("")).toBe("0");
    expect(groupDigits("0005000")).toBe("5.000");
  });
});

describe("signFor / formatSignedDigits", () => {
  it("uses the real minus sign for expense and + for income", () => {
    expect(signFor("expense")).toBe(MINUS_SIGN);
    expect(signFor("income")).toBe("+");
    expect(formatSignedDigits("28000", "expense")).toBe("−28.000");
    expect(formatSignedDigits("13083000", "income")).toBe("+13.083.000");
  });
});
