// Guard (S-05, ADR 4/5): the public web bundle must never contain the
// service-account key, its e-mail domain or the Sheet id.
//   pnpm build:web && pnpm check:web-secrets [dir]
// Scans apps/client/dist (or `dir`). SHEET_ID comes from the environment or
// the .env at JARS_ENV_FILE / the repo root. Prints file + label only, never a
// matched value.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { type Needle, scanDir } from "./check-web-secrets-lib";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function envValFromFile(path: string, key: string): string | undefined {
  if (!existsSync(path)) return undefined;
  const re = new RegExp(`^\\s*${key}\\s*=\\s*(.*?)\\s*$`);
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = re.exec(line);
    if (m && !line.trimStart().startsWith("#")) {
      return (m[1] as string).replace(/^(['"])(.*)\1$/, "$2") || undefined;
    }
  }
  return undefined;
}

const dir = resolve(process.argv[2] ?? join(repoRoot, "apps/client/dist"));
if (!existsSync(dir)) {
  console.error(
    `check:web-secrets: không thấy ${dir} (chạy pnpm build:web trước)`,
  );
  process.exit(2);
}

const envFile = process.env.JARS_ENV_FILE ?? join(repoRoot, ".env");
const sheetId =
  process.env.SHEET_ID?.trim() || envValFromFile(envFile, "SHEET_ID");
const discordToken =
  process.env.DISCORD_BOT_TOKEN?.trim() ||
  process.env.DISCORD_TOKEN?.trim() ||
  envValFromFile(envFile, "DISCORD_BOT_TOKEN") ||
  envValFromFile(envFile, "DISCORD_TOKEN");
const needles: Needle[] = [
  { label: "PRIVATE KEY", value: "PRIVATE KEY" },
  { label: "iam.gserviceaccount.com", value: "iam.gserviceaccount.com" },
  { label: "SHEET_ID value", value: sheetId ?? "" },
  { label: "DISCORD_TOKEN value", value: discordToken ?? "" },
];

const findings = scanDir(dir, needles);
if (findings.length > 0) {
  for (const f of findings) console.error(`LEAK: ${f.label} in ${f.file}`);
  process.exit(1);
}
console.log(
  `check:web-secrets OK (${dir}; SHEET_ID ${sheetId ? "checked" : "NOT set, not checked"})`,
);
