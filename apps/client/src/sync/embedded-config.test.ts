import { describe, expect, it } from "vitest";
import { parseEmbeddedSync } from "./embedded-config";

const ok = { sheetId: "s", clientEmail: "e", privateKey: "k" };

describe("parseEmbeddedSync", () => {
  it("returns the config when complete", () => {
    expect(parseEmbeddedSync({ sync: ok })).toEqual(ok);
  });

  it("is null when extra / sync is absent (web, dev)", () => {
    expect(parseEmbeddedSync(undefined)).toBeNull();
    expect(parseEmbeddedSync({})).toBeNull();
    expect(parseEmbeddedSync({ sync: null })).toBeNull();
  });

  it("is null when a field is missing, empty or not a string", () => {
    expect(parseEmbeddedSync({ sync: { ...ok, privateKey: "" } })).toBeNull();
    expect(parseEmbeddedSync({ sync: { ...ok, sheetId: 1 } })).toBeNull();
    expect(parseEmbeddedSync({ sync: { sheetId: "s" } })).toBeNull();
  });
});
