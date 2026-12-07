import {
  formatVnDate,
  type InvestmentEntryListItem,
  type JarDetail,
  type JarEntry,
  type JarEntryPeer,
  type JarView,
  type Origin,
  toVnIso,
} from "@jars/core";
import { formatInvestmentEntrySubtitle } from "./growth-invest-logic";
import { dm, signedVnd, vnd } from "./jar-shared";

export interface JarLedgerRow {
  id: string;
  kind: "expense" | "in" | "out" | "goal" | "invest-buy" | "invest-sell";
  icon: string;
  color: string | null;
  title: string;
  subtitle: string;
  badge?: string | undefined;
  amount: number;
  amountText: string;
  occurredAt: string;
  balanceBefore: number;
  balanceAfter: number;
  note: string | null;
  origin: Origin;
  updatedAt: string;
  overridden?: boolean;
  transactionId?: string;
  categoryId?: string;
  entryId?: string;
  entryKind?: JarEntry["kind"];
  sourceTxId?: string | null;
  transferGroup?: string | null;
  investmentId?: string | undefined;
  peers: readonly JarEntryPeer[];
}

export interface JarLedgerDay {
  day: string;
  label: string;
  endBalance: number;
  endBalanceText: string;
  rows: JarLedgerRow[];
}

export interface JarLedgerSummary {
  days: JarLedgerDay[];
  carryInBalance: number;
  carryInText: string;
}

/** Trộn sổ cái, giao dịch chi và giao dịch đầu tư, tính số dư chạy theo từng dòng. */
export function buildJarLedgerDays(
  detail: JarDetail,
  allJarsById: ReadonlyMap<string, JarView>,
  investmentEntries: readonly InvestmentEntryListItem[] = [],
): JarLedgerSummary {
  const carryInBalance =
    detail.history.length >= 2
      ? (detail.history[detail.history.length - 2]?.balance ?? 0)
      : 0;
  const entryTitle = (
    e: JarDetail["entries"][number],
    peers: readonly JarEntryPeer[],
  ): {
    title: string;
    sub: string;
    icon: string;
    kind: JarLedgerRow["kind"];
  } => {
    const time = formatVnDate(e.occurredAt, "time");
    if (e.kind === "allocate") {
      return {
        title: "Nạp từ thu nhập",
        sub: e.note?.trim()
          ? `${e.note} · ${time}`
          : `theo công thức chia · ${time}`,
        icon: "call_split",
        kind: e.amount >= 0 ? "in" : "out",
      };
    }
    if (e.kind === "seed") {
      return {
        title: "Chia số dư ban đầu",
        sub: e.note?.trim() ? `${e.note} · ${time}` : `từ Chưa chia · ${time}`,
        icon: "inbox",
        kind: e.amount >= 0 ? "in" : "out",
      };
    }
    if (e.kind === "release") {
      return {
        title: "Trả về Chưa chia",
        sub: e.note?.trim() ? `${e.note} · ${time}` : time,
        icon: "inbox",
        kind: "out",
      };
    }
    const peer = peers[0];
    const peerName = peer
      ? (allJarsById.get(peer.jarId)?.name ?? peer.jarName ?? null)
      : null;
    return {
      title:
        e.amount >= 0
          ? peerName
            ? `Nhận chuyển từ ${peerName}`
            : "Nhận chuyển từ hũ khác"
          : peerName
            ? `Chuyển sang ${peerName}`
            : "Chuyển sang hũ khác",
      sub: e.note?.trim() ? `${e.note} · ${time}` : time,
      icon: "swap_horiz",
      kind: e.amount >= 0 ? "in" : "out",
    };
  };

  const rows: JarLedgerRow[] = [];
  for (const e of detail.entries) {
    const peers = detail.entryPeers[e.id] ?? [];
    const info = entryTitle(e, peers);
    rows.push({
      id: `entry:${e.id}`,
      kind: info.kind,
      icon: info.icon,
      color: null,
      title: info.title,
      subtitle: info.sub,
      amount: e.amount,
      amountText: signedVnd(e.amount),
      occurredAt: toVnIso(e.occurredAt),
      balanceBefore: 0,
      balanceAfter: 0,
      note: e.note,
      origin: e.origin,
      updatedAt: e.updatedAt,
      entryId: e.id,
      entryKind: e.kind,
      sourceTxId: e.sourceTxId,
      transferGroup: e.transferGroup,
      peers,
    });
  }
  for (const tx of detail.transactions) {
    const time = formatVnDate(tx.occurredAt, "time");
    const notePart = tx.note?.trim() ? `${tx.note} · ` : "";
    const overridePart = tx.overridden ? "gắn riêng · " : "";
    rows.push({
      id: `tx:${tx.id}`,
      kind: "expense",
      icon: tx.category.icon ?? "more_horiz",
      color: tx.category.color,
      title: tx.category.name,
      subtitle: `${overridePart}${notePart}${time}`,
      amount: -tx.amount,
      amountText: signedVnd(-tx.amount),
      occurredAt: toVnIso(tx.occurredAt),
      balanceBefore: 0,
      balanceAfter: 0,
      note: tx.note,
      origin: tx.origin,
      updatedAt: tx.updatedAt,
      overridden: tx.overridden,
      transactionId: tx.id,
      categoryId: tx.categoryId,
      peers: [],
    });
  }
  const jarStartIso = `${detail.startDate}T00:00:00+07:00`;
  for (const inv of investmentEntries) {
    const invOccurred = toVnIso(inv.occurredAt);
    if (invOccurred < jarStartIso) continue;
    const isBuy = inv.kind === "buy";
    rows.push({
      id: `invest:${inv.id}`,
      kind: isBuy ? "invest-buy" : "invest-sell",
      icon: "currency_exchange",
      color: null,
      title: `${isBuy ? "Mua" : "Bán"} ${inv.investment.name}`,
      subtitle: formatInvestmentEntrySubtitle(inv),
      badge: "Đổi tài sản",
      amount: inv.balanceEffect,
      amountText: signedVnd(inv.balanceEffect),
      occurredAt: invOccurred,
      balanceBefore: 0,
      balanceAfter: 0,
      note: inv.note,
      origin: inv.origin,
      updatedAt: inv.updatedAt,
      investmentId: inv.investmentId,
      peers: [],
    });
  }

  const byDayAsc = new Map<string, JarLedgerRow[]>();
  for (const row of rows) {
    const day = row.occurredAt.slice(0, 10);
    const list = byDayAsc.get(day) ?? [];
    list.push(row);
    byDayAsc.set(day, list);
  }
  let running = carryInBalance;
  const computed: JarLedgerDay[] = [];
  for (const day of [...byDayAsc.keys()].sort()) {
    const dayRowsAsc = (byDayAsc.get(day) ?? [])
      .slice()
      .sort(
        (a, b) =>
          a.occurredAt.localeCompare(b.occurredAt) ||
          Date.parse(a.updatedAt) - Date.parse(b.updatedAt) ||
          a.id.localeCompare(b.id),
      );
    for (const row of dayRowsAsc) {
      row.balanceBefore = running;
      running += row.amount;
      row.balanceAfter = running;
    }
    computed.push({
      day,
      label: `${formatVnDate(`${day}T00:00:00+07:00`, "day-header")}`,
      endBalance: running,
      endBalanceText: vnd(running),
      rows: dayRowsAsc.reverse(),
    });
  }
  void dm;
  return {
    days: computed.reverse(),
    carryInBalance,
    carryInText: vnd(carryInBalance),
  };
}
