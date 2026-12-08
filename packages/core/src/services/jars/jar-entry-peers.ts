import { jarEntries, jars } from "@jars/db";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { JarEntry, JarEntryPeer } from "../../domain/types";
import { sameInstant } from "../../sync/instant";
import type { Reader } from "./shared";

/** Tìm các bút toán đối ứng (transfer / allocate / seed) để hiển thị trong sổ hũ. */
export function buildEntryPeers(
  r: Reader,
  entries: readonly JarEntry[],
): Record<string, JarEntryPeer[]> {
  if (entries.length === 0) return {};

  const transferGroups = [
    ...new Set(
      entries
        .filter((e) => e.kind === "transfer" && e.transferGroup !== null)
        .map((e) => e.transferGroup as string),
    ),
  ];
  const allocateTxIds = [
    ...new Set(
      entries
        .filter((e) => e.kind === "allocate" && e.sourceTxId !== null)
        .map((e) => e.sourceTxId as string),
    ),
  ];
  const seedOccurredAts = [
    ...new Set(
      entries.filter((e) => e.kind === "seed").map((e) => e.occurredAt),
    ),
  ];

  if (
    transferGroups.length === 0 &&
    allocateTxIds.length === 0 &&
    seedOccurredAts.length === 0
  ) {
    return {};
  }

  const allJars = r
    .select({
      id: jars.id,
      name: jars.name,
      icon: jars.icon,
      color: jars.color,
      sortOrder: jars.sortOrder,
    })
    .from(jars)
    .orderBy(asc(jars.sortOrder), asc(jars.id))
    .all();
  const jarInfoById = new Map(allJars.map((j) => [j.id, j]));
  const jarRank = new Map(allJars.map((j, idx) => [j.id, idx]));

  const toPeer = (row: { jarId: string; amount: number }): JarEntryPeer => {
    const info = jarInfoById.get(row.jarId);
    return info
      ? {
          jarId: row.jarId,
          amount: row.amount,
          jarName: info.name,
          jarIcon: info.icon,
          jarColor: info.color,
        }
      : { jarId: row.jarId, amount: row.amount };
  };

  const sortByJarOrder = (a: JarEntryPeer, b: JarEntryPeer) =>
    (jarRank.get(a.jarId) ?? Number.MAX_SAFE_INTEGER) -
      (jarRank.get(b.jarId) ?? Number.MAX_SAFE_INTEGER) ||
    a.jarId.localeCompare(b.jarId);

  const transferRows =
    transferGroups.length > 0
      ? r
          .select()
          .from(jarEntries)
          .where(
            and(
              isNull(jarEntries.deletedAt),
              eq(jarEntries.kind, "transfer"),
              inArray(jarEntries.transferGroup, transferGroups),
            ),
          )
          .all()
      : [];

  const allocateRows =
    allocateTxIds.length > 0
      ? r
          .select()
          .from(jarEntries)
          .where(
            and(
              isNull(jarEntries.deletedAt),
              eq(jarEntries.kind, "allocate"),
              inArray(jarEntries.sourceTxId, allocateTxIds),
            ),
          )
          .all()
      : [];

  const seedRows =
    seedOccurredAts.length > 0
      ? r
          .select()
          .from(jarEntries)
          .where(
            and(
              isNull(jarEntries.deletedAt),
              eq(jarEntries.kind, "seed"),
              inArray(jarEntries.occurredAt, seedOccurredAts),
            ),
          )
          .all()
      : [];

  const out: Record<string, JarEntryPeer[]> = {};
  for (const e of entries) {
    if (e.kind === "transfer" && e.transferGroup !== null) {
      const peers = transferRows
        .filter((p) => p.transferGroup === e.transferGroup && p.id !== e.id)
        .map(toPeer)
        .sort(sortByJarOrder);
      if (peers.length > 0) out[e.id] = peers;
    } else if (e.kind === "allocate" && e.sourceTxId !== null) {
      const peers = allocateRows
        .filter(
          (p) =>
            p.sourceTxId === e.sourceTxId &&
            p.jarId !== e.jarId &&
            p.id !== e.id,
        )
        .map(toPeer)
        .sort(sortByJarOrder);
      if (peers.length > 0) out[e.id] = peers;
    } else if (e.kind === "seed") {
      const peers = seedRows
        .filter(
          (p) =>
            p.id !== e.id &&
            p.occurredAt === e.occurredAt &&
            p.origin === e.origin &&
            sameInstant(p.updatedAt, e.updatedAt),
        )
        .map(toPeer)
        .sort(sortByJarOrder);
      if (peers.length > 0) out[e.id] = peers;
    }
  }
  return out;
}
