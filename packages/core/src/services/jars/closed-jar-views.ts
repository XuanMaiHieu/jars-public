import { categories, jarEntries, jarOverrides, transactions } from "@jars/db";
import { and, eq, gte, inArray, isNull, lt, lte, sql, sum } from "drizzle-orm";
import type { JarView } from "../../domain/types";
import { goalProgress } from "../../jars";
import { monthRange, toVnIso } from "../../time";
import { buildGoalCyclesView } from "./goal-cycle-queries";
import {
  activeOverrideJoinCond,
  type JarRow,
  liveJarsOrdered,
  type Reader,
  singleJarLedgerAndSpend,
} from "./shared";

/** Tạo `JarView` cho một hũ đã đóng (bao gồm tổng nạp, tổng chi và biến động tháng). */
export function buildClosedJarView(
  r: Reader,
  j: JarRow,
  month: string,
  instantIso: string,
): JarView {
  const untilVn = toVnIso(instantIso);
  const todayVn = untilVn.slice(0, 10);
  const { start: mStart, end: mEnd } = monthRange(month);
  const { balance, spent } = singleJarLedgerAndSpend(r, j, untilVn);
  const liveJarIds = liveJarsOrdered(r).map((item) => item.id);

  const totalInRow = r
    .select({
      pos: sql<
        number | null
      >`sum(case when ${jarEntries.amount} > 0 then ${jarEntries.amount} else 0 end)`,
    })
    .from(jarEntries)
    .where(
      and(
        eq(jarEntries.jarId, j.id),
        isNull(jarEntries.deletedAt),
        lte(jarEntries.occurredAt, untilVn),
      ),
    )
    .get();

  const monthRow = r
    .select({
      pos: sql<
        number | null
      >`sum(case when ${jarEntries.amount} > 0 and ${jarEntries.kind} in ('allocate', 'transfer') then ${jarEntries.amount} else 0 end)`,
      neg: sql<
        number | null
      >`sum(case when ${jarEntries.amount} < 0 then -${jarEntries.amount} else 0 end)`,
    })
    .from(jarEntries)
    .where(
      and(
        eq(jarEntries.jarId, j.id),
        isNull(jarEntries.deletedAt),
        gte(jarEntries.occurredAt, mStart),
        lt(jarEntries.occurredAt, mEnd),
      ),
    )
    .get();

  const startIso = `${j.startDate}T00:00:00+07:00`;
  const effectiveFrom = mStart > startIso ? mStart : startIso;
  const monthSpendRow =
    effectiveFrom >= mEnd
      ? null
      : r
          .select({ total: sum(transactions.amount) })
          .from(transactions)
          .innerJoin(categories, eq(categories.id, transactions.categoryId))
          .leftJoin(
            jarOverrides,
            activeOverrideJoinCond(liveJarIds.length > 0 ? liveJarIds : [j.id]),
          )
          .where(
            and(
              isNull(transactions.deletedAt),
              eq(categories.type, "expense"),
              gte(transactions.occurredAt, effectiveFrom),
              lt(transactions.occurredAt, mEnd),
              inArray(jarOverrides.jarId, [j.id]),
            ),
          )
          .get();

  const monthPos = Number(monthRow?.pos ?? 0);
  const monthNeg = Number(monthRow?.neg ?? 0);
  const monthSpent = Number(monthSpendRow?.total ?? 0);

  return {
    ...j,
    balance,
    monthIn: monthPos,
    monthSpent,
    totalSpent: spent,
    totalIn: Number(totalInRow?.pos ?? 0),
    monthOut: monthSpent + monthNeg,
    loanNet: 0,
    investNet: 0,
    children: [],
    progress:
      j.kind === "goal" && j.target !== null && j.deadline !== null
        ? goalProgress(
            j.target,
            balance,
            j.deadline,
            todayVn,
            j.feedMonthly == null
              ? undefined
              : {
                  feedMonthly: j.feedMonthly,
                  monthReceived: monthPos,
                },
            buildGoalCyclesView(j, balance, [], [], todayVn) ?? undefined,
          )
        : null,
  };
}

/** Danh sách mục tiêu đã đóng, mới cập nhật nhất đứng trước (ADR 26). */
export function buildClosedGoalViews(
  r: Reader,
  month: string,
  instantIso: string,
): JarView[] {
  return liveJarsOrdered(r)
    .filter((j) => j.kind === "goal" && j.status === "closed")
    .sort(
      (a, b) =>
        b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
    )
    .map((j) => buildClosedJarView(r, j, month, instantIso));
}
