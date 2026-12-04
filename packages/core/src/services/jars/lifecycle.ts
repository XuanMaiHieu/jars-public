import {
  categories,
  jarCategories,
  jarEntries,
  jarOverrides,
  jars,
  transactions,
} from "@jars/db";
import { and, eq, gte, inArray, isNull, lte, max, ne, sum } from "drizzle-orm";
import { type JarsDb, runTx } from "../../db";
import { JarsError } from "../../domain/errors";
import {
  jarDeleteSchema,
  jarInputSchema,
  jarPatchSchema,
  jarShapeIssues,
  uuidSchema,
} from "../../domain/schemas";
import type { Jar } from "../../domain/types";
import { bumpedTimestamp } from "../../sync/instant";
import { toVnIso } from "../../time";
import { parseOrThrow, type ServiceContext } from "../context";
import {
  compensateFallenOverrides,
  insertJarRelease,
  insertJarTransfer,
} from "./assignments";
import { resolveGoalAnchorOnUpdate } from "./goal-cycles";
import {
  activeOverrideJoinCond,
  assertEligibleParent,
  assertGoalLimits,
  BPS_MAX,
  type JarRow,
  liveJarRow,
  openJarsOrdered,
  singleJarLedgerAndSpend,
} from "./shared";

export function createJar(
  db: JarsDb,
  ctx: ServiceContext,
  input: unknown,
): Jar {
  const data = parseOrThrow(jarInputSchema, input);
  return runTx(db, (tx) => {
    if (data.kind === "goal") {
      if (data.parentId !== null) {
        assertEligibleParent(tx, data.parentId);
      }
      assertGoalLimits(tx, {
        parentId: data.parentId,
        feedBps: data.feedBps,
      });
    }
    let sortOrder = data.sortOrder;
    if (sortOrder === undefined) {
      const last = tx
        .select({ m: max(jars.sortOrder) })
        .from(jars)
        .where(isNull(jars.deletedAt))
        .get();
      sortOrder = (last?.m ?? -1) + 1;
    }
    return tx
      .insert(jars)
      .values({
        id: ctx.newId(),
        name: data.name,
        icon: data.icon,
        color: data.color,
        kind: data.kind,
        parentId: data.parentId,
        startDate: data.startDate,
        target: data.target,
        deadline: data.deadline,
        feedBps: data.feedBps,
        feedMonthly: data.feedMonthly,
        renewMonths: data.renewMonths,
        cycleStart: null,
        status: "active",
        sortOrder,
        updatedAt: ctx.now(),
        deletedAt: null,
        origin: ctx.origin,
      })
      .returning()
      .get();
  });
}

export function updateJar(
  db: JarsDb,
  ctx: ServiceContext,
  id: string,
  patch: unknown,
): Jar {
  const jarId = parseOrThrow(uuidSchema, id);
  const data = parseOrThrow(jarPatchSchema, patch);
  return runTx(db, (tx) => {
    const cur = liveJarRow(tx, jarId);
    const merged = {
      name: data.name ?? cur.name,
      icon: data.icon === undefined ? cur.icon : data.icon,
      color: data.color === undefined ? cur.color : data.color,
      kind: cur.kind,
      parentId: data.parentId === undefined ? cur.parentId : data.parentId,
      startDate: data.startDate ?? cur.startDate,
      target: data.target === undefined ? cur.target : data.target,
      deadline: data.deadline === undefined ? cur.deadline : data.deadline,
      feedBps: data.feedBps === undefined ? cur.feedBps : data.feedBps,
      feedMonthly:
        data.feedMonthly === undefined ? cur.feedMonthly : data.feedMonthly,
      renewMonths:
        data.renewMonths === undefined ? cur.renewMonths : data.renewMonths,
      cycleStart: cur.cycleStart ?? null,
      status: data.status ?? cur.status,
    };

    const stamp = ctx.now();
    const untilVn = toVnIso(stamp);

    if (cur.kind === "goal") {
      const anchored = resolveGoalAnchorOnUpdate(
        tx,
        cur,
        data,
        merged.startDate,
        untilVn,
      );
      merged.cycleStart = anchored.cycleStart;
      merged.deadline = anchored.deadline;
    }

    const issues = jarShapeIssues(merged);
    if (issues.length > 0) {
      throw new JarsError("VALIDATION", issues.join("; "), {
        details: issues,
      });
    }
    if (cur.kind !== "goal" && merged.status !== "active") {
      throw new JarsError(
        "VALIDATION",
        "Chỉ hũ mục tiêu mới có thể chuyển trạng thái",
      );
    }

    if (cur.kind === "goal") {
      if (merged.parentId === jarId) {
        throw new JarsError(
          "VALIDATION",
          "Hũ mục tiêu không thể là mẹ của chính nó",
        );
      }
      if (data.parentId !== undefined && data.parentId !== null) {
        assertEligibleParent(tx, data.parentId);
      }
      if (merged.status !== "closed") {
        // Chỉ kiểm Σ feed_bps khi thay đổi làm tăng phần % đang nhận của hũ mẹ.
        const bpsIncreased =
          cur.status === "closed" ||
          merged.parentId !== cur.parentId ||
          (merged.feedBps ?? 0) > (cur.feedBps ?? 0);
        if (bpsIncreased) {
          assertGoalLimits(tx, {
            excludeJarId: jarId,
            parentId: merged.parentId,
            feedBps: merged.feedBps,
          });
        }
      }
    }

    // Đóng hũ mục tiêu: bù các override rơi ra ngoài rồi chuyển phần dư về hũ mẹ/Chưa chia.
    if (
      cur.kind === "goal" &&
      cur.status !== "closed" &&
      merged.status === "closed"
    ) {
      const { balance } = singleJarLedgerAndSpend(tx, cur, untilVn);
      const openMap = new Map(
        openJarsOrdered(tx)
          .filter((j) => j.id !== jarId)
          .map((j) => [j.id, j]),
      );
      const catToJarAfter = new Map<string, JarRow>();
      for (const jc of tx
        .select()
        .from(jarCategories)
        .where(isNull(jarCategories.deletedAt))
        .all()) {
        const dest = openMap.get(jc.jarId);
        if (dest) catToJarAfter.set(jc.categoryId, dest);
      }
      compensateFallenOverrides(tx, ctx, {
        closingJar: cur,
        untilVn,
        stamp,
        note: `Đóng mục tiêu ${merged.name}`,
        catToJarAfter,
      });

      if (balance !== 0) {
        const parent =
          merged.parentId !== null ? openMap.get(merged.parentId) : undefined;
        if (parent) {
          insertJarTransfer(tx, ctx, {
            fromJarId: jarId,
            toJarId: parent.id,
            amount: balance,
            occurredAt: untilVn,
            stamp,
            note: `Đóng mục tiêu ${merged.name}`,
          });
        } else {
          insertJarRelease(tx, ctx, {
            jarId,
            amount: balance,
            occurredAt: untilVn,
            stamp,
            note: `Đóng mục tiêu ${merged.name}`,
          });
        }
      }
    }

    return tx
      .update(jars)
      .set({
        name: merged.name,
        icon: merged.icon,
        color: merged.color,
        parentId: merged.parentId,
        startDate: merged.startDate,
        target: merged.target,
        deadline: merged.deadline,
        feedBps: merged.feedBps,
        feedMonthly: merged.feedMonthly,
        renewMonths: merged.renewMonths,
        cycleStart: merged.cycleStart,
        status: merged.status,
        updatedAt: stamp,
        origin: ctx.origin,
      })
      .where(eq(jars.id, jarId))
      .returning()
      .get();
  });
}

export function softDeleteJar(
  db: JarsDb,
  ctx: ServiceContext,
  id: string,
  input?: unknown,
): void {
  const jarId = parseOrThrow(uuidSchema, id);
  const data = parseOrThrow(jarDeleteSchema, input ?? {});
  runTx(db, (tx) => {
    const jar = liveJarRow(tx, jarId);

    if (data.balanceTo !== null) {
      if (data.balanceTo === jarId) {
        throw new JarsError(
          "VALIDATION",
          "Hũ nhận số dư phải khác hũ đang xoá",
        );
      }
      const dest = liveJarRow(tx, data.balanceTo);
      if (dest.status === "closed") {
        throw new JarsError("VALIDATION", "Hũ nhận số dư đã đóng");
      }
    }

    const liveCatLinks = tx
      .select({
        id: jarCategories.id,
        categoryId: jarCategories.categoryId,
        updatedAt: jarCategories.updatedAt,
        catDeletedAt: categories.deletedAt,
      })
      .from(jarCategories)
      .leftJoin(categories, eq(categories.id, jarCategories.categoryId))
      .where(
        and(eq(jarCategories.jarId, jarId), isNull(jarCategories.deletedAt)),
      )
      .all();

    const hasLiveCategory = liveCatLinks.some((l) => l.catDeletedAt === null);
    if (hasLiveCategory && data.categoriesTo === null) {
      throw new JarsError(
        "VALIDATION",
        "Chọn hũ tiếp nhận các danh mục chi của hũ này trước khi xoá",
      );
    }

    let catDestJar: JarRow | null = null;
    if (data.categoriesTo !== null) {
      if (data.categoriesTo === jarId) {
        throw new JarsError(
          "VALIDATION",
          "Hũ tiếp nhận danh mục phải khác hũ đang xoá",
        );
      }
      catDestJar = liveJarRow(tx, data.categoriesTo);
      if (catDestJar.kind !== "spend" || catDestJar.status === "closed") {
        throw new JarsError(
          "VALIDATION",
          "Hũ tiếp nhận danh mục phải là hũ chi tiêu đang hoạt động",
        );
      }
    }

    const earlierEntryTs = tx
      .select({ ts: jarEntries.updatedAt })
      .from(jarEntries)
      .where(eq(jarEntries.jarId, jarId))
      .all()
      .map((r) => r.ts);
    const catTimestamps = tx
      .select({ ts: jarCategories.updatedAt })
      .from(jarCategories)
      .all()
      .map((r) => r.ts);
    const stamp = bumpedTimestamp(ctx.now(), [
      jar.updatedAt,
      ...earlierEntryTs,
      ...catTimestamps,
    ]);
    const untilVn = toVnIso(stamp);

    const openBefore = openJarsOrdered(tx);
    const openIdsBefore = openBefore.map((j) => j.id);
    const { balance } = singleJarLedgerAndSpend(tx, jar, untilVn);

    // Quy tắc xoá hũ có danh mục: tách phần bù chi cũ (spentMoved) khỏi balanceTo
    // để hũ tiếp nhận danh mục không bị trừ chi cũ 2 lần.
    const movedCatIds = liveCatLinks.map((l) => l.categoryId);
    let spentMoved = 0;
    if (catDestJar !== null && movedCatIds.length > 0) {
      const movedRow = tx
        .select({ total: sum(transactions.amount) })
        .from(transactions)
        .innerJoin(categories, eq(categories.id, transactions.categoryId))
        .leftJoin(jarOverrides, activeOverrideJoinCond(openIdsBefore))
        .where(
          and(
            isNull(transactions.deletedAt),
            eq(categories.type, "expense"),
            gte(
              transactions.occurredAt,
              `${catDestJar.startDate}T00:00:00+07:00`,
            ),
            lte(transactions.occurredAt, untilVn),
            inArray(transactions.categoryId, movedCatIds),
            isNull(jarOverrides.jarId),
          ),
        )
        .get();
      spentMoved = Number(movedRow?.total ?? 0);
    }

    const openAfterMap = new Map(
      openBefore.filter((j) => j.id !== jarId).map((j) => [j.id, j]),
    );
    const catToJarAfter = new Map<string, JarRow>();
    for (const jc of tx
      .select()
      .from(jarCategories)
      .where(isNull(jarCategories.deletedAt))
      .all()) {
      const targetJarId = jc.jarId === jarId ? data.categoriesTo : jc.jarId;
      if (targetJarId !== null) {
        const dest = openAfterMap.get(targetJarId);
        if (dest) catToJarAfter.set(jc.categoryId, dest);
      }
    }
    const touchedIds = compensateFallenOverrides(tx, ctx, {
      closingJar: jar,
      untilVn,
      stamp,
      note: `Xoá hũ ${jar.name}`,
      catToJarAfter,
    });

    // Cặp transfer (a): sang categoriesTo số +spentMoved.
    if (data.categoriesTo !== null && spentMoved > 0) {
      insertJarTransfer(tx, ctx, {
        fromJarId: jarId,
        toJarId: data.categoriesTo,
        amount: spentMoved,
        occurredAt: untilVn,
        stamp,
        note: `Bù chi cũ khi xoá hũ ${jar.name}`,
      });
      touchedIds.push(data.categoriesTo);
    }

    // Cặp transfer / release (b): sang balanceTo số jar.balance (có thể âm).
    if (balance !== 0) {
      if (data.balanceTo !== null) {
        insertJarTransfer(tx, ctx, {
          fromJarId: jarId,
          toJarId: data.balanceTo,
          amount: balance,
          occurredAt: untilVn,
          stamp,
          note: `Xoá hũ ${jar.name}`,
        });
        touchedIds.push(data.balanceTo);
      } else {
        insertJarRelease(tx, ctx, {
          jarId,
          amount: balance,
          occurredAt: untilVn,
          stamp,
          note: `Xoá hũ ${jar.name}`,
        });
      }
    }

    if (liveCatLinks.length > 0) {
      if (data.categoriesTo !== null) {
        tx.update(jarCategories)
          .set({
            jarId: data.categoriesTo,
            updatedAt: stamp,
            origin: ctx.origin,
          })
          .where(
            and(
              eq(jarCategories.jarId, jarId),
              isNull(jarCategories.deletedAt),
            ),
          )
          .run();
      } else {
        tx.update(jarCategories)
          .set({
            deletedAt: stamp,
            updatedAt: stamp,
            origin: ctx.origin,
          })
          .where(
            and(
              eq(jarCategories.jarId, jarId),
              isNull(jarCategories.deletedAt),
            ),
          )
          .run();
      }
    }

    // Mục tiêu con thành hũ độc lập (PRD §8 #11).
    tx.update(jars)
      .set({ parentId: null, updatedAt: stamp, origin: ctx.origin })
      .where(and(eq(jars.parentId, jarId), isNull(jars.deletedAt)))
      .run();

    tx.update(jars)
      .set({ deletedAt: stamp, updatedAt: stamp, origin: ctx.origin })
      .where(eq(jars.id, jarId))
      .run();
  });
}

export function restoreJar(db: JarsDb, ctx: ServiceContext, id: string): Jar {
  const jarId = parseOrThrow(uuidSchema, id);
  return runTx(db, (tx) => {
    const row = tx.select().from(jars).where(eq(jars.id, jarId)).get();
    if (!row) throw new JarsError("NOT_FOUND", `Jar ${jarId} not found`);
    if (row.deletedAt === null) return row;

    const deletedStamp = row.deletedAt;
    const now = bumpedTimestamp(ctx.now(), [deletedStamp]);

    let restoredParentId = row.parentId;
    if (row.kind === "goal") {
      if (restoredParentId !== null) {
        const parent = tx
          .select()
          .from(jars)
          .where(and(eq(jars.id, restoredParentId), isNull(jars.deletedAt)))
          .get();
        if (!parent || parent.status === "closed") {
          restoredParentId = null;
        }
      }
      if (row.status !== "closed") {
        assertGoalLimits(tx, {
          excludeJarId: jarId,
          parentId: restoredParentId,
          feedBps: row.feedBps,
        });
      }
    }

    // Hoàn tác các bút toán transfer/release đã ghi lúc xoá (cùng updatedAt === deletedStamp).
    const deleteEntries = tx
      .select()
      .from(jarEntries)
      .where(
        and(
          eq(jarEntries.jarId, jarId),
          isNull(jarEntries.deletedAt),
          eq(jarEntries.updatedAt, deletedStamp),
        ),
      )
      .all();

    for (const entry of deleteEntries) {
      if (entry.kind === "transfer" && entry.transferGroup !== null) {
        tx.update(jarEntries)
          .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
          .where(
            and(
              eq(jarEntries.transferGroup, entry.transferGroup),
              isNull(jarEntries.deletedAt),
            ),
          )
          .run();
      } else if (entry.kind === "release") {
        tx.update(jarEntries)
          .set({ deletedAt: now, updatedAt: now, origin: ctx.origin })
          .where(eq(jarEntries.id, entry.id))
          .run();
      }
    }

    // Hoàn tác chuyển danh mục sang hũ khác lúc xoá.
    tx.update(jarCategories)
      .set({ jarId, updatedAt: now, origin: ctx.origin })
      .where(
        and(
          isNull(jarCategories.deletedAt),
          eq(jarCategories.updatedAt, deletedStamp),
        ),
      )
      .run();
    tx.update(jarCategories)
      .set({ deletedAt: null, updatedAt: now, origin: ctx.origin })
      .where(
        and(
          eq(jarCategories.jarId, jarId),
          eq(jarCategories.deletedAt, deletedStamp),
        ),
      )
      .run();

    // Gắn lại mục tiêu con từng mất mẹ ở đúng thời điểm xoá (nếu không vượt 100% feed_bps).
    const orphanedGoals = tx
      .select()
      .from(jars)
      .where(
        and(
          isNull(jars.deletedAt),
          eq(jars.kind, "goal"),
          isNull(jars.parentId),
          eq(jars.updatedAt, deletedStamp),
        ),
      )
      .all();
    if (orphanedGoals.length > 0) {
      const existingChildrenBps = tx
        .select({ feedBps: jars.feedBps })
        .from(jars)
        .where(
          and(
            isNull(jars.deletedAt),
            eq(jars.parentId, jarId),
            ne(jars.status, "closed"),
          ),
        )
        .all()
        .reduce((s, g) => s + (g.feedBps ?? 0), 0);
      const orphanOpenBps = orphanedGoals
        .filter((g) => g.status !== "closed")
        .reduce((s, g) => s + (g.feedBps ?? 0), 0);
      if (existingChildrenBps + orphanOpenBps <= BPS_MAX) {
        tx.update(jars)
          .set({ parentId: jarId, updatedAt: now, origin: ctx.origin })
          .where(
            inArray(
              jars.id,
              orphanedGoals.map((g) => g.id),
            ),
          )
          .run();
      }
    }

    return tx
      .update(jars)
      .set({
        parentId: restoredParentId,
        deletedAt: null,
        updatedAt: now,
        origin: ctx.origin,
      })
      .where(eq(jars.id, jarId))
      .returning()
      .get();
  });
}
