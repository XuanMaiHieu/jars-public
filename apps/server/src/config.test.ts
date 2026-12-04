import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

describe("loadConfig", () => {
  it("applies defaults and resolves paths against the repo root", () => {
    const c = loadConfig({}, "/repo");
    expect(c).toEqual({
      port: 8787,
      dbPath: "/repo/data/jars.db",
      clientDist: "/repo/apps/client/dist",
      sheetId: undefined,
      googleSaKeyFile: undefined,
      corsOrigins: [],
      btmcApiKey: undefined,
    });
  });

  it("reads overrides, keeps absolute paths and :memory:", () => {
    const c = loadConfig(
      {
        PORT: "9000",
        DB_PATH: "/tmp/x.db",
        CLIENT_DIST: "out",
        SHEET_ID: "abc",
        GOOGLE_SA_KEY_FILE: "key/sa.json",
        BTMC_API_KEY: "test-key",
      },
      "/repo",
    );
    expect(c.port).toBe(9000);
    expect(c.dbPath).toBe("/tmp/x.db");
    expect(c.clientDist).toBe("/repo/out");
    expect(c.sheetId).toBe("abc");
    expect(c.googleSaKeyFile).toBe("/repo/key/sa.json");
    expect(c.btmcApiKey).toBe("test-key");
    expect(loadConfig({ DB_PATH: ":memory:" }, "/repo").dbPath).toBe(
      ":memory:",
    );
  });

  it("treats blank values as unset and rejects a bad PORT", () => {
    expect(loadConfig({ PORT: " ", SHEET_ID: "" }, "/r").port).toBe(8787);
    expect(() => loadConfig({ PORT: "abc" }, "/r")).toThrow();
  });
});

describe("loadConfig CORS_ORIGINS", () => {
  it("splits a comma list and drops blanks", () => {
    const c = loadConfig(
      { CORS_ORIGINS: " http://localhost:8081, ,http://a.test " },
      "/repo",
    );
    expect(c.corsOrigins).toEqual(["http://localhost:8081", "http://a.test"]);
  });
});
