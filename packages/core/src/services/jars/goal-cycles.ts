import { goalCycleMarks } from "@jars/db";
import { and, eq, isNull } from "drizzle-orm";
import { type JarsDb, type JarsTx, runTx } from "../../db";
import { JarsError } from "../../domain/errors";
import { goalCycleSkipMarkId } from "../../domain/ids";
import type { GoalCycleMark } from "../../domain/jar-plan-types";
import { goalCycleSkipInputSchema } from "../../domain/schemas.jar-plans";
import {
  currentCycleIndex,
  cycleAt,
  cycleDeadline,
  isCycleSkipped,
  resetGoalCycleAnchor,
} from "../../jars/goal-cycles";
import { bumpedTimestamp } from "../../sync/instant";
import { toVnIso } from "../../time";
import { parseOrThrow, type ServiceContext } from "../context";
import { loadGoalBatchState } from "./goal-batch-state";
import { type JarRow, liveJarRow } from "./shared";

interface OpenRecurringGoal {
  jar: JarRow;
  target: number;
  deadline: string;
  renewMonths: number;
}

/** Bỏ qua kỳ `cycleIndex` của mục tiêu lặp (PRD-08 §2.4). */
export function skipGoalCycle(
  db: JarsDb,
  ctx: ServiceContext,
  input: unknown,
): GoalCycleMark {
  const data = parseOrThrow(goalCycleSkipInputSchema, input);
  return runTx(db, (tx) => {
    const goal = assertOpenRecurringGoal(tx, data.jarId);
    const now = ctx.now();
    const untilVn = toVnIso(now);
    const todayVn = untilVn.slice(0, 10);
    if (
      data.cycleIndex >
      currentCycleIndex(goal.deadline, goal.renewMonths, todayVn)
    ) {
      throw new JarsError("VALIDATION", "Không thể bỏ qua kỳ trong tương lai");
    }

    const anchor = goal.jar.cycleStart ?? goal.jar.startDate;
    const cycle = cycleAt(
      goal.deadline,
      goal.renewMonths,
      anchor,
      data.cycleIndex,
    );
    assertGoalCycleSkippable(
      tx,
      goal,
      anchor,
      cycle.deadline,
      data.cycleIndex,
      untilVn,
      todayVn,
    );

    return upsertGoalCycleSkip(tx, {
      jarId: goal.jar.id,
      cycleStart: anchor,
      cycleDeadline: cycle.deadline,
      now,
      origin: ctx.origin,
    });
  });
}

/** Huỷ bỏ qua kỳ `cycleIndex` của mục tiêu lặp (xoá mềm dòng mark). */
export function unskipGoalCycle(
  db: JarsDb,
  ctx: ServiceContext,
  input: unknown,
): void {
  const data = parseOrThrow(goalCycleSkipInputSchema, input);
  runTx(db, (tx) => {
    const jar = liveJarRow(tx, data.jarId);
    if (
      jar.kind !== "goal" ||
      jar.deadline === null ||
      jar.renewMonths == null
    ) {
      throw new JarsError(
        "VALIDATION",
        "Chỉ mục tiêu lặp lại mới huỷ bỏ qua được kỳ",
      );
    }
    const anchor = jar.cycleStart ?? jar.startDate;
    const deadline = cycleDeadline(
      jar.deadline,
      jar.renewMonths,
      data.cycleIndex,
    );
    const markId = goalCycleSkipMarkId(jar.id, anchor, deadline);
    const cur = tx
      .select()
      .from(goalCycleMarks)
      .where(
        and(eq(goalCycleMarks.id, markId), isNull(goalCycleMarks.deletedAt)),
      )
      .get();
    if (!cur) {
      throw new JarsError("NOT_FOUND", `GoalCycleMark ${markId} not found`);
    }
    const stamp = bumpedTimestamp(ctx.now(), [cur.updatedAt]);
    tx.update(goalCycleMarks)
      .set({ deletedAt: stamp, updatedAt: stamp, origin: ctx.origin })
      .where(eq(goalCycleMarks.id, markId))
      .run();
  });
}

/**
 * Tính lại `cycleStart` và `deadline` khi `updateJar` sửa `target`, `deadline`
 * hoặc `renewMonths` trên hũ mục tiêu (PRD-08 §2.3).
 * Sửa tên, icon, màu, cách tách không đổi mốc.
 */
export function resolveGoalAnchorOnUpdate(
  tx: JarsTx,
  cur: JarRow,
  patch: {
    target?: number | null | undefined;
    deadline?: string | null | undefined;
    renewMonths?: number | null | undefined;
  },
  mergedStartDate: string,
  untilVn: string,
): { cycleStart: string | null; deadline: string | null } {
  if (cur.kind !== "goal" || cur.target === null || cur.deadline === null) {
    return {
      cycleStart: cur.cycleStart ?? null,
      deadline: patch.deadline === undefined ? cur.deadline : patch.deadline,
    };
  }
  const { changed, deadlineChanged } = detectGoalScheduleChange(cur, patch);
  if (!changed) {
    return { cycleStart: cur.cycleStart ?? null, deadline: cur.deadline };
  }

  const state = loadGoalBatchState(tx, [cur], untilVn);
  const result = resetGoalCycleAnchor({
    target: cur.target,
    deadline: cur.deadline,
    renewMonths: cur.renewMonths ?? null,
    cycleStart: cur.cycleStart ?? cur.startDate,
    status: cur.status,
    balance: state.balanceByJar.get(cur.id) ?? 0,
    spends: state.spendsByJar.get(cur.id) ?? [],
    skips: state.skipsByJar.get(cur.id) ?? [],
    today: untilVn.slice(0, 10),
    ...(deadlineChanged && patch.deadline != null
      ? { newDeadline: patch.deadline }
      : {}),
  });
  if (!result.ok) {
    const message =
      result.reason === "deadline-before-today"
        ? "Hạn mục tiêu phải từ hôm nay trở đi"
        : "Hạn mục tiêu phải từ mốc kỳ hiện tại trở đi";
    throw new JarsError("VALIDATION", message);
  }
  const nextCycleStart =
    result.cycleStart === mergedStartDate && cur.cycleStart == null
      ? null
      : result.cycleStart;
  return { cycleStart: nextCycleStart, deadline: result.deadline };
}

function assertOpenRecurringGoal(tx: JarsTx, jarId: string): OpenRecurringGoal {
  const jar = liveJarRow(tx, jarId);
  if (jar.kind !== "goal" || jar.target === null || jar.deadline === null) {
    throw new JarsError("VALIDATION", "Chỉ hũ mục tiêu mới có kỳ");
  }
  if (jar.status === "closed") {
    throw new JarsError("VALIDATION", "Hũ mục tiêu đã đóng");
  }
  if (jar.renewMonths == null) {
    throw new JarsError(
      "VALIDATION",
      "Chỉ mục tiêu lặp lại mới bỏ qua được kỳ",
    );
  }
  return {
    jar,
    target: jar.target,
    deadline: jar.deadline,
    renewMonths: jar.renewMonths,
  };
}

function assertGoalCycleSkippable(
  tx: JarsTx,
  goal: OpenRecurringGoal,
  anchor: string,
  cycleDeadlineStr: string,
  cycleIndex: number,
  untilVn: string,
  todayVn: string,
): void {
  const state = loadGoalBatchState(tx, [goal.jar], untilVn);
  const canSkip = isCycleSkipped(
    {
      target: goal.target,
      deadline: goal.deadline,
      renewMonths: goal.renewMonths,
      cycleStart: anchor,
      status: goal.jar.status,
      balance: state.balanceByJar.get(goal.jar.id) ?? 0,
      spends: state.spendsByJar.get(goal.jar.id) ?? [],
      skips: [{ cycleStart: anchor, cycleDeadline: cycleDeadlineStr }],
    },
    cycleIndex,
    todayVn,
  );
  if (!canSkip) {
    throw new JarsError(
      "VALIDATION",
      "Kỳ này đã có khoản chi, không thể bỏ qua",
    );
  }
}

function upsertGoalCycleSkip(
  tx: JarsTx,
  opts: {
    jarId: string;
    cycleStart: string;
    cycleDeadline: string;
    now: string;
    origin: ServiceContext["origin"];
  },
): GoalCycleMark {
  const markId = goalCycleSkipMarkId(
    opts.jarId,
    opts.cycleStart,
    opts.cycleDeadline,
  );
  const existing = tx
    .select()
    .from(goalCycleMarks)
    .where(eq(goalCycleMarks.id, markId))
    .get();
  const stamp = bumpedTimestamp(opts.now, existing ? [existing.updatedAt] : []);
  const values = {
    cycleStart: opts.cycleStart,
    cycleDeadline: opts.cycleDeadline,
    kind: "skip" as const,
    updatedAt: stamp,
    deletedAt: null,
    origin: opts.origin,
  };
  return tx
    .insert(goalCycleMarks)
    .values({ id: markId, jarId: opts.jarId, ...values })
    .onConflictDoUpdate({ target: goalCycleMarks.id, set: values })
    .returning()
    .get();
}

function detectGoalScheduleChange(
  cur: JarRow,
  patch: {
    target?: number | null | undefined;
    deadline?: string | null | undefined;
    renewMonths?: number | null | undefined;
  },
): { changed: boolean; deadlineChanged: boolean } {
  const targetChanged =
    patch.target !== undefined && patch.target !== cur.target;
  const deadlineChanged =
    patch.deadline !== undefined && patch.deadline !== cur.deadline;
  const renewChanged =
    patch.renewMonths !== undefined &&
    (patch.renewMonths ?? null) !== (cur.renewMonths ?? null);
  return {
    changed: targetChanged || deadlineChanged || renewChanged,
    deadlineChanged,
  };
}
