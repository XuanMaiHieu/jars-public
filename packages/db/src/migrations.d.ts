// Types for `@jars/db/migrations` (migrations/migrations.js, emitted by
// drizzle-kit / `pnpm db:expo`). Shape = what drizzle-orm's expo migrator takes.
declare const migrations: {
  journal: {
    entries: {
      idx: number;
      when: number;
      tag: string;
      breakpoints: boolean;
    }[];
  };
  migrations: Record<string, string>;
};
export default migrations;
