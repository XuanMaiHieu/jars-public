import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  isExcludedPath,
  type PublicFinding,
  parseBlocklist,
  parseIgnoreRules,
  scanPublicContent,
} from "./public-export-rules";

interface CliOptions {
  outDir: string;
  remote: string | undefined;
  message: string;
  push: boolean;
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function parseArgs(argv: readonly string[]): CliOptions {
  const today = new Date().toISOString().slice(0, 10);
  let outDir = join(tmpdir(), "jars-public-export");
  let remote = process.env.PUBLIC_REPO_URL?.trim() || undefined;
  let message = `sync: ${today}`;
  let push = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--out" && argv[i + 1]) outDir = resolve(argv[++i] as string);
    else if (arg === "--remote" && argv[i + 1]) remote = argv[++i];
    else if (arg === "--message" && argv[i + 1]) message = argv[++i] as string;
    else if (arg === "--push") push = true;
  }
  return { outDir, remote, message, push };
}

function runGit(cwd: string, args: readonly string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function tryGit(cwd: string, args: readonly string[]): boolean {
  try {
    execFileSync("git", args, { cwd, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function readEnvVal(path: string, key: string): string | undefined {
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

function loadExportFiles(): { kept: string[]; excluded: number } {
  const raw = execFileSync("git", ["ls-files", "-z"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  const tracked = raw.split("\0").filter((p) => p !== "");
  const ignorePath = join(repoRoot, ".publicignore");
  const rules = existsSync(ignorePath)
    ? parseIgnoreRules(readFileSync(ignorePath, "utf8"))
    : [];
  const kept = tracked.filter((rel) => !isExcludedPath(rel, rules));
  return { kept, excluded: tracked.length - kept.length };
}

function prepareTargetRepo(outDir: string, remote: string | undefined): void {
  const hasGit = existsSync(join(outDir, ".git"));
  if (!hasGit) {
    rmSync(outDir, { recursive: true, force: true });
    if (
      remote &&
      tryGit(repoRoot, [
        "clone",
        "--depth",
        "1",
        "--branch",
        "main",
        remote,
        outDir,
      ])
    ) {
      return;
    }
    mkdirSync(outDir, { recursive: true });
    runGit(outDir, ["init", "-b", "main"]);
    if (remote) runGit(outDir, ["remote", "add", "origin", remote]);
    return;
  }
  if (remote) {
    if (!tryGit(outDir, ["remote", "set-url", "origin", remote])) {
      runGit(outDir, ["remote", "add", "origin", remote]);
    }
    if (tryGit(outDir, ["fetch", "origin", "main"])) {
      tryGit(outDir, ["reset", "--hard", "origin/main"]);
    }
  }
}

function syncSnapshot(outDir: string, relFiles: readonly string[]): void {
  for (const entry of readdirSync(outDir)) {
    if (entry === ".git") continue;
    rmSync(join(outDir, entry), { recursive: true, force: true });
  }
  for (const rel of relFiles) {
    const src = join(repoRoot, rel);
    if (!existsSync(src)) continue;
    const dst = join(outDir, rel);
    mkdirSync(dirname(dst), { recursive: true });
    cpSync(src, dst);
  }
}

const ALLOW_TEST_FIXTURE_FILES = new Set([
  "packages/core/src/sheets/test-key.ts",
]);

function scanExportedDir(
  outDir: string,
  relFiles: readonly string[],
): PublicFinding[] {
  const blockPath = join(repoRoot, ".public-blocklist.local");
  const blocklist = existsSync(blockPath)
    ? parseBlocklist(readFileSync(blockPath, "utf8"))
    : [];
  const envFile = process.env.JARS_ENV_FILE ?? join(repoRoot, ".env");
  const secrets = [
    { label: "SHEET_ID value", value: readEnvVal(envFile, "SHEET_ID") ?? "" },
    {
      label: "DISCORD_TOKEN value",
      value:
        readEnvVal(envFile, "DISCORD_BOT_TOKEN") ??
        readEnvVal(envFile, "DISCORD_TOKEN") ??
        "",
    },
  ];
  const findings: PublicFinding[] = [];
  for (const rel of relFiles) {
    const full = join(outDir, rel);
    if (!existsSync(full) || statSync(full).isDirectory()) continue;
    const content = readFileSync(full).toString("latin1");
    const found = scanPublicContent(rel, content, { blocklist, secrets });
    for (const f of found) {
      if (f.label === "PRIVATE KEY" && ALLOW_TEST_FIXTURE_FILES.has(rel)) {
        continue;
      }
      findings.push(f);
    }
  }
  return findings;
}

function main(): void {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.push && !opts.remote) {
    console.error("Thiếu --remote <url> (hoặc PUBLIC_REPO_URL) khi --push");
    process.exit(2);
  }
  const { kept, excluded } = loadExportFiles();
  prepareTargetRepo(opts.outDir, opts.remote);
  syncSnapshot(opts.outDir, kept);

  const findings = scanExportedDir(opts.outDir, kept);
  if (findings.length > 0) {
    for (const f of findings) console.error(`LEAK: ${f.label} in ${f.file}`);
    process.exit(1);
  }

  runGit(opts.outDir, ["add", "-A"]);
  const status = runGit(opts.outDir, ["status", "--short"]);
  const stat = runGit(opts.outDir, ["diff", "--cached", "--stat"]);
  console.log(
    `export:public OK (${kept.length} files exported, ${excluded} excluded, 0 leaks) -> ${opts.outDir}`,
  );
  if (stat) console.log(stat);
  if (!status) {
    console.log("Không có thay đổi so với lần export trước.");
    return;
  }
  if (!opts.push) {
    console.log(
      `Dry-run hoàn tất. Kiểm tra diff tại: git -C ${opts.outDir} diff --cached`,
    );
    return;
  }
  runGit(opts.outDir, ["commit", "-m", opts.message]);
  runGit(opts.outDir, ["push", "-u", "origin", "main"]);
  console.log("Đã commit & push snapshot sạch lên origin/main.");
}

main();
