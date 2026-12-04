import { describe, expect, it } from "vitest";
import { canRunImportForOrigin, IMPORT_ORIGIN } from "./index";

describe("@jars/tools", () => {
  it("accepts only the import origin for CLI import tool", () => {
    expect(IMPORT_ORIGIN).toBe("import");
    expect(canRunImportForOrigin("import")).toBe(true);
    expect(canRunImportForOrigin("web")).toBe(false);
  });
});
