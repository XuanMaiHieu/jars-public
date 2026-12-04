import { describe, expect, it } from "vitest";
import { backendFor, canRefreshPricesFor, resolveApiBaseUrl } from "./backend";

describe("backendFor", () => {
  it("uses HTTP on web and local SQLite elsewhere", () => {
    expect(backendFor("web")).toBe("http");
    expect(backendFor("android")).toBe("local");
    expect(backendFor("ios")).toBe("local");
  });

  it("canRefreshPricesFor chỉ bật trên web (http)", () => {
    expect(canRefreshPricesFor("web")).toBe(true);
    expect(canRefreshPricesFor("android")).toBe(false);
    expect(canRefreshPricesFor("ios")).toBe(false);
  });
});

describe("resolveApiBaseUrl", () => {
  it("defaults to localhost:8787 in dev", () => {
    expect(
      resolveApiBaseUrl({
        envUrl: undefined,
        dev: true,
        origin: "http://localhost:8081",
      }),
    ).toBe("http://localhost:8787");
  });

  it("uses the page origin in production", () => {
    expect(
      resolveApiBaseUrl({
        envUrl: undefined,
        dev: false,
        origin: "https://jars.example.com",
      }),
    ).toBe("https://jars.example.com");
  });

  it("EXPO_PUBLIC_API_URL overrides both, without trailing slash", () => {
    for (const dev of [true, false]) {
      expect(
        resolveApiBaseUrl({
          envUrl: " http://10.0.0.5:8787/ ",
          dev,
          origin: "http://x",
        }),
      ).toBe("http://10.0.0.5:8787");
    }
  });

  it("treats an empty env value as unset", () => {
    expect(
      resolveApiBaseUrl({ envUrl: "", dev: true, origin: "http://x" }),
    ).toBe("http://localhost:8787");
  });
});
