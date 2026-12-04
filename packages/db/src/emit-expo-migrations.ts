// Emits `migrations/migrations.js` for the Expo migrator (ADR 13).
//
// drizzle-kit (`driver: "expo"`) writes this file only when it creates a NEW
// migration, so it can't bootstrap or repair it. This module renders the same
// bytes from `meta/_journal.json`; the unit test + `pnpm db:expo:check` fail
// when the committed file drifts from the journal.
//
//   node src/emit-expo-migrations.ts          # (re)write migrations.js
//   node src/emit-expo-migrations.ts --check  # exit 1 when out of date
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export interface JournalEntry {
  idx: number;
  tag: string;
}
export interface Journal {
  entries: JournalEntry[];
}

/** Byte-for-byte what drizzle-kit's `embeddedMigrations(journal, "expo")` renders. */
export function renderExpoMigrations(journal: Journal): string {
  const id = (e: JournalEntry) => `m${e.idx.toString().padStart(4, "0")}`;
  let content =
    "// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo\n\n";
  content += "import journal from './meta/_journal.json';\n";
  for (const e of journal.entries) {
    content += `import ${id(e)} from './${e.tag}.sql';\n`;
  }
  content += `
  export default {
    journal,
    migrations: {
      ${journal.entries.map(id).join(",\n")}
    }
  }
  `;
  return content;
}

export const migrationsDir: string = fileURLToPath(
  new URL("../migrations/", import.meta.url),
);

export function readJournal(dir: string = migrationsDir): Journal {
  return JSON.parse(
    readFileSync(`${dir}meta/_journal.json`, "utf8"),
  ) as Journal;
}

/** Empty list = in sync. Otherwise human-readable problems. */
export function checkExpoMigrations(dir: string = migrationsDir): string[] {
  const problems: string[] = [];
  const journal = readJournal(dir);
  for (const e of journal.entries) {
    if (!existsSync(`${dir}${e.tag}.sql`)) {
      problems.push(`missing ${e.tag}.sql listed in _journal.json`);
    }
  }
  const file = `${dir}migrations.js`;
  if (!existsSync(file)) {
    problems.push("migrations.js is missing");
  } else if (readFileSync(file, "utf8") !== renderExpoMigrations(journal)) {
    problems.push("migrations.js does not match meta/_journal.json");
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--check")) {
    const problems = checkExpoMigrations();
    for (const p of problems) console.error(`expo migrations: ${p}`);
    if (problems.length > 0) {
      console.error(
        "Run `pnpm --filter @jars/db db:expo` and commit the result.",
      );
      process.exit(1);
    }
    console.log("expo migrations: in sync");
  } else {
    writeFileSync(
      `${migrationsDir}migrations.js`,
      renderExpoMigrations(readJournal()),
    );
    console.log("expo migrations: wrote migrations/migrations.js");
  }
}
