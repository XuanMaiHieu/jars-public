import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkExpoMigrations,
  migrationsDir,
  readJournal,
  renderExpoMigrations,
} from "./emit-expo-migrations";

describe("renderExpoMigrations", () => {
  it("renders the drizzle-kit layout for two entries", () => {
    const out = renderExpoMigrations({
      entries: [
        { idx: 0, tag: "0000_init" },
        { idx: 1, tag: "0001_more" },
      ],
    });
    expect(out).toContain("import journal from './meta/_journal.json';\n");
    expect(out).toContain("import m0000 from './0000_init.sql';\n");
    expect(out).toContain("import m0001 from './0001_more.sql';\n");
    expect(out).toContain("m0000,\nm0001\n");
  });
});

describe("committed migrations.js", () => {
  it("is in sync with meta/_journal.json (run `pnpm db:expo` after db:generate)", () => {
    expect(checkExpoMigrations()).toEqual([]);
  });

  it("lists every .sql file in the journal", () => {
    const tags = readJournal().entries.map((e) => `${e.tag}.sql`);
    const sqlFiles = readdirSync(migrationsDir).filter((f) =>
      f.endsWith(".sql"),
    );
    expect(sqlFiles.sort()).toEqual(tags.sort());
  });
});

describe("checkExpoMigrations", () => {
  function tmpMigrations(js: string | null, tags: string[]): string {
    const dir = `${mkdtempSync(join(tmpdir(), "jars-mig-"))}/`;
    mkdirSync(`${dir}meta`);
    const journal = { entries: tags.map((tag, idx) => ({ idx, tag })) };
    writeFileSync(`${dir}meta/_journal.json`, JSON.stringify(journal));
    for (const t of tags) writeFileSync(`${dir}${t}.sql`, "select 1;");
    if (js !== null) writeFileSync(`${dir}migrations.js`, js);
    return dir;
  }

  it("flags a stale migrations.js after a new journal entry", () => {
    const stale = renderExpoMigrations({
      entries: [{ idx: 0, tag: "0000_a" }],
    });
    const dir = tmpMigrations(stale, ["0000_a", "0001_b"]);
    expect(checkExpoMigrations(dir)).toEqual([
      "migrations.js does not match meta/_journal.json",
    ]);
  });

  it("flags a missing migrations.js", () => {
    expect(checkExpoMigrations(tmpMigrations(null, ["0000_a"]))).toEqual([
      "migrations.js is missing",
    ]);
  });

  it("accepts an up-to-date file", () => {
    const js = renderExpoMigrations({ entries: [{ idx: 0, tag: "0000_a" }] });
    expect(checkExpoMigrations(tmpMigrations(js, ["0000_a"]))).toEqual([]);
  });
});
