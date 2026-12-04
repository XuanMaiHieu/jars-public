import { describe, expect, it } from "vitest";
import { digitsFromText, groupDigits } from "./panel-logic";

describe("panel amount helpers", () => {
  it("groups thousands and hides zero", () => {
    expect(groupDigits("5000000")).toBe("5.000.000");
    expect(groupDigits("999")).toBe("999");
    expect(groupDigits("0")).toBe("");
  });
  it("normalises typed text and caps length", () => {
    expect(digitsFromText("5.000.0a00")).toBe("5000000");
    expect(digitsFromText("")).toBe("0");
    expect(digitsFromText("1234567890123456")).toHaveLength(12);
  });
});
