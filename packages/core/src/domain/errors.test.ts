import { describe, expect, it } from "vitest";
import {
  ERROR_CODES,
  ERROR_HTTP_STATUS,
  ERROR_MESSAGES_VI,
  isJarsError,
  JarsError,
} from "./errors";

describe("JarsError", () => {
  it("carries code, Vietnamese message and HTTP status", () => {
    const e = new JarsError("DUPLICATE_NAME", "dup", { details: { n: 1 } });
    expect(e).toBeInstanceOf(Error);
    expect(isJarsError(e)).toBe(true);
    expect(e.code).toBe("DUPLICATE_NAME");
    expect(e.message).toBe("dup");
    expect(e.messageVi).toBe("Đã có danh mục cùng tên.");
    expect(e.httpStatus).toBe(409);
    expect(e.details).toEqual({ n: 1 });
  });

  it("defaults message to the code and keeps cause", () => {
    const cause = new Error("x");
    const e = new JarsError("INTERNAL", undefined, { cause });
    expect(e.message).toBe("INTERNAL");
    expect(e.cause).toBe(cause);
  });

  it("every code has a non-empty Vietnamese message and valid HTTP status", () => {
    for (const code of ERROR_CODES) {
      expect(ERROR_MESSAGES_VI[code].length).toBeGreaterThan(0);
      expect(ERROR_HTTP_STATUS[code]).toBeGreaterThanOrEqual(400);
    }
  });

  it("isJarsError rejects plain errors", () => {
    expect(isJarsError(new Error("x"))).toBe(false);
    expect(isJarsError({ code: "VALIDATION" })).toBe(false);
  });
});
