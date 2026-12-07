import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { createServices, type JarsDb, type JarView, nowIso } from "@jars/core";
import * as schema from "@jars/db";
import { jarEntries, jars } from "@jars/db";
import Database from "better-sqlite3";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";

export interface ClosedGoalCompCandidate {
  goalId: string;
  goalName: string;
  transferGroup: string;
  amount: number;
  entryIds: [string, string];
}

export interface CleanupResult {
  applied: boolean;
  candidates: ClosedGoalCompCandidate[];
}

function sumOpenJars(views: readonly JarView[]): number {
  let total = 0;
  for (const j of views) {
    total += j.balance + sumOpenJars(j.children);
  }
  return total;
}

function findMatchingCompPair(
  db: JarsDb,
  goalId: string,
  goalName: string,
  shortfall: number,
): ClosedGoalCompCandidate | null {
  const goalOuts = db
    .select()
    .from(jarEntries)
    .where(
      and(
        eq(jarEntries.jarId, goalId),
        eq(jarEntries.kind, "transfer"),
        isNull(jarEntries.deletedAt),
      ),
    )
    .all()
    .filter(
      (e) =>
        e.transferGroup !== null &&
        e.amount === -shortfall &&
        (e.note ?? "").startsWith("Đóng mục tiêu "),
    );

  if (goalOuts.length !== 1) return null;
  const outEntry = goalOuts[0];
  if (!outEntry?.transferGroup) return null;

  const groupRows = db
    .select()
    .from(jarEntries)
    .where(
      and(
        eq(jarEntries.transferGroup, outEntry.transferGroup),
        isNull(jarEntries.deletedAt),
      ),
    )
    .all();

  if (groupRows.length !== 2) return null;
  const peer = groupRows.find(
    (e) => e.id !== outEntry.id && e.amount === shortfall,
  );
  if (!peer) return null;

  return {
    goalId,
    goalName,
    transferGroup: outEntry.transferGroup,
    amount: shortfall,
    entryIds: [outEntry.id, peer.id],
  };
}

/**
 * Tìm và soft-delete các cặp bút toán bù chi cũ (`compensateFallenOverrides`)
 * trên các mục tiêu đã đóng trước ADR 26 để sổ hũ mẹ sạch hoàn toàn.
 */
export function cleanupClosedGoalCompensations(
  db: JarsDb,
  opts: { apply: boolean; now?: () => string },
): CleanupResult {
  const nowFn = opts.now ?? nowIso;
  const ctx = { origin: "web" as const, now: nowFn, newId: randomUUID };
  const svc = createServices(db, ctx);
  const closedGoals = db
    .select()
    .from(jars)
    .where(
      and(
        eq(jars.kind, "goal"),
        eq(jars.status, "closed"),
        isNull(jars.deletedAt),
      ),
    )
    .all();

  const candidates: ClosedGoalCompCandidate[] = [];
  for (const goal of closedGoals) {
    const detail = svc.jars.get(goal.id);
    const totalSpent = detail.totalSpent ?? 0;
    if (detail.balance >= 0 || totalSpent <= 0) continue;
    const match = findMatchingCompPair(db, goal.id, goal.name, -detail.balance);
    if (match) candidates.push(match);
  }

  if (!opts.apply || candidates.length === 0) {
    return { applied: false, candidates };
  }

  const stamp = nowFn();
  const idsToDelete = candidates.flatMap((c) => c.entryIds);
  db.transaction((tx) => {
    tx.update(jarEntries)
      .set({ deletedAt: stamp, updatedAt: stamp })
      .where(inArray(jarEntries.id, idsToDelete))
      .run();

    for (const c of candidates) {
      const after = createServices(tx as unknown as JarsDb, ctx).jars.get(
        c.goalId,
      );
      if (after.balance !== 0) {
        throw new Error(
          `Mục tiêu ${c.goalName} sau dọn có số dư ${after.balance} != 0`,
        );
      }
    }

    const ov = createServices(tx as unknown as JarsDb, ctx).jars.list();
    if (
      ov.balance === null ||
      ov.unallocated === null ||
      sumOpenJars(ov.jars) + ov.unallocated !== ov.balance
    ) {
      throw new Error(
        "Lệch bất biến tổng tiền sau khi dọn dữ liệu đóng mục tiêu",
      );
    }
  });

  return { applied: true, candidates };
}

function runCli(): void {
  const args = process.argv.slice(2);
  const dbIdx = args.indexOf("--db");
  const dbPath = dbIdx >= 0 ? args[dbIdx + 1] : undefined;
  const apply = args.includes("--apply");
  if (!dbPath) {
    console.error("Thiếu --db <đường-dẫn-sqlite>");
    process.exit(1);
  }
  const sqlite = new Database(dbPath);
  sqlite.pragma("foreign_keys = ON");
  const db: JarsDb = drizzle(sqlite, { schema });
  try {
    const result = cleanupClosedGoalCompensations(db, { apply });
    console.log(JSON.stringify(result, null, 2));
  } finally {
    sqlite.close();
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  runCli();
}
