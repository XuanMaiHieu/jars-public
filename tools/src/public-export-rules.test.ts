import { describe, expect, it } from "vitest";
import {
  isExcludedPath,
  parseBlocklist,
  parseIgnoreRules,
  scanPublicContent,
} from "./public-export-rules";

describe("public-export-rules", () => {
  it("parseIgnoreRules bỏ dòng trống, comment và chuẩn hoá dấu gạch đầu", () => {
    const rules = parseIgnoreRules(
      "# comment\n\n/docs/deploy.md\n  docs/epics/  \n",
    );
    expect(rules).toEqual(["docs/deploy.md", "docs/epics/"]);
  });

  it("isExcludedPath khớp đúng file, thư mục con và không khớp nhầm prefix cùng tên", () => {
    const rules = ["docs/deploy.md", "docs/epics/", "spikes/"];
    expect(isExcludedPath("docs/deploy.md", rules)).toBe(true);
    expect(isExcludedPath("docs/epics/README.md", rules)).toBe(true);
    expect(isExcludedPath("docs/epics/prompts/F-01.md", rules)).toBe(true);
    expect(isExcludedPath("spikes/f03/index.ts", rules)).toBe(true);
    expect(isExcludedPath("docs/deploy-guide.md", rules)).toBe(false);
    expect(isExcludedPath("docs/epics-summary.md", rules)).toBe(false);
    expect(isExcludedPath("packages/core/src/index.ts", rules)).toBe(false);
  });

  it("parseBlocklist bỏ dòng trống và comment", () => {
    expect(parseBlocklist("# note\n\nsecret-host\n  local-user \n")).toEqual([
      "secret-host",
      "local-user",
    ]);
  });

  it("scanPublicContent bắt đủ pattern tổng quát mà không lộ giá trị khớp", () => {
    const sample = [
      [
        "-----BEGIN RSA ",
        "PRIVATE KEY-----\nMIIEowIBAAKCAQEA1234567890abcd",
      ].join(""),
      ["bot@my-real-proj.", "iam.gserviceaccount.com"].join(""),
      ["/Us", "ers/devuser/work/app"].join(""),
      ["/ho", "me/runner/app"].join(""),
      ["http://192.", "168.1.50:8787"].join(""),
      ["https://claude.", "ai/artifact/abc123"].join(""),
      ["bookkeeping_export_", "2026_11_15.xlsx"].join(""),
    ].join("\n");

    const findings = scanPublicContent("sample.ts", sample);
    expect(findings.map((f) => f.label)).toEqual([
      "PRIVATE KEY",
      "service-account email",
      "macOS user path",
      "Linux home path",
      "private LAN IP",
      "personal artifact link",
      "timestamped export file",
    ]);
    for (const f of findings) {
      expect(f.label).not.toContain("devuser");
      expect(f.label).not.toContain(["192.", "168.1.50"].join(""));
    }
  });

  it("scanPublicContent bắt blocklist không phân biệt hoa thường và secrets khớp chính xác", () => {
    const findings = scanPublicContent(
      "doc.md",
      "Server at DEMO-PRIVATE-DOMAIN with TOKEN_ABC",
      {
        blocklist: ["demo-private-domain"],
        secrets: [{ label: "SHEET_ID value", value: "TOKEN_ABC" }],
      },
    );
    expect(findings).toEqual([
      { file: "doc.md", label: "blocklist term" },
      { file: "doc.md", label: "SHEET_ID value" },
    ]);
  });
});
