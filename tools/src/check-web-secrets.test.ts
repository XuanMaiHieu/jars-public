import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type Needle, scanContent, scanDir } from "./check-web-secrets-lib";

const needles: Needle[] = [
  { label: "PRIVATE KEY", value: "PRIVATE KEY" },
  { label: "iam", value: "iam.gserviceaccount.com" },
  { label: "SHEET_ID value", value: "sheet-abc-123" },
  { label: "empty", value: "" },
];

describe("check-web-secrets", () => {
  it("reports labels of matching needles, ignores empty ones", () => {
    expect(scanContent("-----BEGIN PRIVATE KEY-----", needles)).toEqual([
      "PRIVATE KEY",
    ]);
    expect(
      scanContent("x@example.iam.gserviceaccount.com sheet-abc-123", needles),
    ).toEqual(["iam", "SHEET_ID value"]);
    expect(scanContent("clean bundle", needles)).toEqual([]);
  });

  it("scans nested files and finds a fake key", () => {
    const dir = mkdtempSync(join(tmpdir(), "jars-guard-"));
    mkdirSync(join(dir, "_expo/static/js"), { recursive: true });
    writeFileSync(join(dir, "index.html"), "<html></html>");
    expect(scanDir(dir, needles)).toEqual([]);
    const leak = join(dir, "_expo/static/js/app.js");
    writeFileSync(leak, 'var k="-----BEGIN PRIVATE KEY-----\\nabc";');
    expect(scanDir(dir, needles)).toEqual([
      { file: leak, label: "PRIVATE KEY" },
    ]);
  });
});
