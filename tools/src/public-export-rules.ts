export interface PublicPattern {
  label: string;
  regex: RegExp;
}

export interface PublicFinding {
  file: string;
  label: string;
}

export interface ScanPublicOptions {
  patterns?: readonly PublicPattern[];
  blocklist?: readonly string[];
  secrets?: readonly { label: string; value: string }[];
}

export const DEFAULT_PUBLIC_PATTERNS: readonly PublicPattern[] = [
  {
    label: "PRIVATE KEY",
    regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\r\n]+[A-Za-z0-9+/=]{20,}/,
  },
  {
    label: "service-account email",
    regex:
      /[a-z0-9._%+-]+@(?!example\.iam\.gserviceaccount\.com)[a-z0-9-]+\.iam\.gserviceaccount\.com/i,
  },
  { label: "macOS user path", regex: /\/Users\/[^/\s"']+\// },
  { label: "Linux home path", regex: /\/home\/[^/\s"']+\// },
  { label: "private LAN IP", regex: /\b192\.168\.\d+\.\d+\b/ },
  { label: "personal artifact link", regex: /claude\.ai\/artifact\// },
  { label: "timestamped export file", regex: /bookkeeping_export_\d{4}_/ },
];

export function parseIgnoreRules(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map((line) => line.replace(/^\/+/, ""));
}

export function isExcludedPath(
  relPath: string,
  rules: readonly string[],
): boolean {
  const normalized = relPath.replaceAll("\\", "/").replace(/^\/+/, "");
  return rules.some((rule) =>
    rule.endsWith("/")
      ? normalized.startsWith(rule)
      : normalized === rule || normalized.startsWith(`${rule}/`),
  );
}

export function parseBlocklist(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
}

/** Quét nội dung một file; chỉ trả nhãn phát hiện, không bao giờ trả giá trị khớp. */
export function scanPublicContent(
  relPath: string,
  content: string,
  opts: ScanPublicOptions = {},
): PublicFinding[] {
  const out: PublicFinding[] = [];
  const patterns = opts.patterns ?? DEFAULT_PUBLIC_PATTERNS;
  for (const p of patterns) {
    if (p.regex.test(content)) {
      out.push({ file: relPath, label: p.label });
    }
  }
  const lower = content.toLowerCase();
  for (const term of opts.blocklist ?? []) {
    if (term !== "" && lower.includes(term.toLowerCase())) {
      out.push({ file: relPath, label: `blocklist term` });
    }
  }
  for (const s of opts.secrets ?? []) {
    if (s.value !== "" && content.includes(s.value)) {
      out.push({ file: relPath, label: s.label });
    }
  }
  return out;
}
