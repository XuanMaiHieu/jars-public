import { JarsError } from "@jars/core";
import { describe, expect, it } from "vitest";
import {
  errorFromBody,
  errorFromResponse,
  NETWORK_MESSAGE_VI,
  NetworkError,
  userMessage,
} from "./errors";

describe("errors", () => {
  it("maps known JarsError and NetworkError to Vietnamese user messages", () => {
    expect(userMessage(new JarsError("NOT_FOUND"))).toBe(
      "Không tìm thấy dữ liệu.",
    );
    expect(userMessage(new JarsError("DUPLICATE_NAME"))).toBe(
      "Đã có danh mục cùng tên.",
    );
    expect(userMessage(new NetworkError())).toBe(NETWORK_MESSAGE_VI);
    expect(userMessage(new Error("raw internal details"))).toBe(
      "Đã xảy ra lỗi. Vui lòng thử lại.",
    );
    expect(userMessage("boom")).toBe("Đã xảy ra lỗi. Vui lòng thử lại.");
  });

  it("maps server error bodies and falls back to INTERNAL on invalid payloads", async () => {
    const err = errorFromBody(409, {
      error: {
        code: "CATEGORY_TYPE_LOCKED",
        message: "Khoá loại",
        details: { count: 3 },
      },
    });
    expect(err.code).toBe("CATEGORY_TYPE_LOCKED");
    expect(err.details).toEqual({ count: 3 });

    const invalid = await errorFromResponse({
      ok: false,
      status: 502,
      json: () => Promise.reject(new SyntaxError("bad json")),
    });
    expect(invalid.code).toBe("INTERNAL");
    expect(invalid.details).toEqual({ status: 502 });
  });
});
