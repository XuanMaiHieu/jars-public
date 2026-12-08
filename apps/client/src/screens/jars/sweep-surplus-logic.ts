import { addMonths, type JarDetail, type JarView } from "@jars/core";
import { shortVnd } from "./jar-shared";

export const SWEEP_NOTE_PREFIX = "Chốt dư tháng ";

export interface SweepQuickChip {
  key: "prev-surplus" | "all-free";
  label: string;
  amount: number;
}

export interface SweepSurplusModel {
  fromJarId: string;
  fromJarName: string;
  toJarId: string;
  toJarName: string;
  reserved: number;
  freeBalance: number;
  prevMonthSurplus: number;
  alreadySweptThisMonth: boolean;
  emphasized: boolean;
  pillLabel: string;
  defaultAmount: number;
  defaultNote: string;
  chips: SweepQuickChip[];
}

export interface SweepPreview {
  fromBefore: number;
  fromAfter: number;
  toBefore: number;
  toAfter: number;
  touchesReserved: boolean;
  exceedsBalance: boolean;
}

/** Tính dữ liệu gợi ý Chuyển dư về Tăng trưởng cho PA 5 Header Quick Pill & Sheet. */
export function computeSweepSurplusModel({
  jar,
  savingJar,
  month,
}: {
  jar: JarDetail;
  savingJar: JarView | null;
  month: string;
}): SweepSurplusModel | null {
  if (
    jar.kind !== "spend" ||
    jar.status === "closed" ||
    !savingJar ||
    savingJar.id === jar.id
  ) {
    return null;
  }

  const reserved = jar.bills?.reserved ?? 0;
  const freeBalance = Math.max(0, jar.balance - reserved);
  if (freeBalance <= 0) return null;

  const carryIn =
    jar.history.length >= 2
      ? (jar.history[jar.history.length - 2]?.balance ?? 0)
      : 0;
  const prevMonthSurplus = Math.min(freeBalance, Math.max(0, carryIn));

  const alreadySweptThisMonth = jar.entries.some((e) => {
    if (e.kind !== "transfer" || e.amount >= 0) return false;
    if (!(e.note ?? "").startsWith(SWEEP_NOTE_PREFIX)) return false;
    const peers = jar.entryPeers[e.id] ?? [];
    return peers.some((p) => p.jarId === savingJar.id);
  });

  const emphasized = prevMonthSurplus > 0 && !alreadySweptThisMonth;
  const pillLabel = emphasized ? `Dồn ${shortVnd(prevMonthSurplus)}` : "Dồn dư";
  const defaultAmount = prevMonthSurplus > 0 ? prevMonthSurplus : freeBalance;

  const chips: SweepQuickChip[] = [];
  if (prevMonthSurplus > 0) {
    chips.push({
      key: "prev-surplus",
      label: `Dư tháng trước · ${shortVnd(prevMonthSurplus)}`,
      amount: prevMonthSurplus,
    });
  }
  if (freeBalance > 0 && freeBalance !== prevMonthSurplus) {
    chips.push({
      key: "all-free",
      label: `Tất cả ngoài cố định · ${shortVnd(freeBalance)}`,
      amount: freeBalance,
    });
  }

  const prevMonth = addMonths(month, -1);
  const prevMonthLabel = `${prevMonth.slice(5, 7)}/${prevMonth.slice(0, 4)}`;

  return {
    fromJarId: jar.id,
    fromJarName: jar.name,
    toJarId: savingJar.id,
    toJarName: savingJar.name,
    reserved,
    freeBalance,
    prevMonthSurplus,
    alreadySweptThisMonth,
    emphasized,
    pillLabel,
    defaultAmount,
    defaultNote: `${SWEEP_NOTE_PREFIX}${prevMonthLabel} về ${savingJar.name}`,
    chips,
  };
}

/** Tính số dư trước/sau của 2 hũ khi xem trước thao tác chuyển dư. */
export function computeSweepPreview(
  jar: JarDetail,
  savingJar: JarView,
  amount: number,
): SweepPreview {
  const safeAmount = Math.max(0, amount);
  const reserved = jar.bills?.reserved ?? 0;
  const freeBalance = Math.max(0, jar.balance - reserved);
  return {
    fromBefore: jar.balance,
    fromAfter: jar.balance - safeAmount,
    toBefore: savingJar.balance,
    toAfter: savingJar.balance + safeAmount,
    touchesReserved: safeAmount > freeBalance && safeAmount <= jar.balance,
    exceedsBalance: safeAmount > jar.balance,
  };
}
