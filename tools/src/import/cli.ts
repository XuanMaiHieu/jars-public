import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { importRows } from "./legacy-import";
import { openDb } from "./open-db";
import { readLegacyXlsx } from "./xlsx-reader";

const USAGE =
  "Usage: pnpm --filter @jars/tools import:xlsx <file.xlsx> --db <path> [--dry-run] [--strict]";

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      db: { type: "string" },
      "dry-run": { type: "boolean", default: false },
      strict: { type: "boolean", default: false },
    },
  });
  const file = positionals[0];
  if (!file || !values.db) {
    console.error(USAGE);
    return 2;
  }
  const dryRun = values["dry-run"] === true;

  const rows = await readLegacyXlsx(file);
  // A dry run must not create or migrate a real DB file: use memory if absent.
  const dbPath = dryRun && !existsSync(values.db) ? ":memory:" : values.db;
  const { db, close } = openDb(dbPath);
  try {
    const s = importRows(db, rows, { dryRun, strict: values.strict === true });
    const out = [
      dryRun ? "DRY RUN (nothing written)" : "IMPORT",
      `rows read:            ${s.rowsRead}`,
      `categories created:   ${s.categoriesCreated}`,
      `categories skipped:   ${s.categoriesSkipped}`,
      `transactions created: ${s.transactionsCreated}`,
      `transactions skipped: ${s.transactionsSkipped}`,
      `errors:               ${s.errors.length}`,
      `total income:         ${s.totalIncome.toLocaleString("en-US")}`,
      `total expense:        ${s.totalExpense.toLocaleString("en-US")}`,
    ];
    console.log(out.join("\n"));
    for (const e of s.errors) {
      console.log(
        `  error ${e.row === null ? "-" : `row ${e.row}`}: ${e.message}`,
      );
    }
    return s.errors.length > 0 ? 1 : 0;
  } finally {
    close();
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  },
);
