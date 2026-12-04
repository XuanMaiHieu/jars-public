import {
  daysBetween,
  type JarView,
  type LoanView,
  type UnallocatedIncome,
} from "@jars/core";
import { dm, tint, vnd } from "../jars/jar-shared";
import { pickDonorJar } from "../jars/jars-logic";

export type AlertKind = "over" | "warn" | "due";

export interface AlertTarget {
  pathname: string;
  params?: Record<string, string> | undefined;
}

export interface AlertItem {
  key: string;
  kind: AlertKind;
  source: "jar" | "loan";
  tone: "err" | "warn";
  tag: string;
  tagIcon: string;
  name: string;
  icon: string;
  color: string | null;
  period: string;
  bigNum: string;
  bigText: string;
  short: string;
  sub: string;
  hint: string;
  hasBar: boolean;
  barPct: number;
  spent: string;
  limit: string;
  act: string;
  actTarget: AlertTarget;
  linkLabel: string;
  linkTarget: AlertTarget;
  snoozeLabel: string;
  snoozeUntil: string;
  sortDate: string;
  jarId?: string | undefined;
  loanId?: string | undefined;
}

export const KIND_ORDER: Record<AlertKind, number> = {
  over: 0,
  warn: 1,
  due: 2,
};

export function jarDetailTarget(id: string): AlertTarget {
  return { pathname: `/hu/${id}` };
}

export function loanTarget(id: string): AlertTarget {
  return { pathname: `/hu/muon-no/${id}` };
}

/** Hũ âm / chi nhanh / sắp hết → cảnh báo; ổn → null. */
export function jarAlert(
  jar: JarView,
  allTopJars: readonly JarView[],
  today: string,
): AlertItem | null {
  if (jar.balance < 0) {
    const donor = pickDonorJar(jar.id, allTopJars);
    const missing = Math.abs(jar.balance);
    return {
      key: `j:neg:${jar.id}:${today.slice(0, 7)}`,
      kind: "over",
      source: "jar",
      tone: "warn",
      tag: "Hũ đang âm",
      tagIcon: "swap_horiz",
      name: jar.name,
      icon: jar.icon ?? "savings",
      color: jar.color,
      period: `Tháng ${Number(today.slice(5, 7))}`,
      bigNum: vnd(missing),
      bigText: "đang âm trong hũ",
      short: `Âm ${vnd(missing)}`,
      sub: `Đã chi nhiều hơn số tiền hiện có trong ${jar.name}.`,
      hint: donor
        ? `Tiêu trước một chút, không sao. Chuyển bù từ ${donor.name} hoặc đợi kỳ lương tới.`
        : "Tiêu trước một chút, không sao. Có thể chuyển bù từ hũ khác.",
      hasBar: jar.monthIn > 0,
      barPct:
        jar.monthIn > 0
          ? Math.min(100, Math.round((jar.monthSpent / jar.monthIn) * 100))
          : 100,
      spent: vnd(jar.monthSpent),
      limit: vnd(jar.monthIn),
      act: donor ? `Bù từ ${donor.name}` : "Chuyển bù",
      actTarget: {
        pathname: "/hu/form",
        params: {
          screen: "chuyen",
          ...(donor ? { from: donor.id } : {}),
          to: jar.id,
          amount: String(missing),
        },
      },
      linkLabel: "Xem chi tiết hũ",
      linkTarget: jarDetailTarget(jar.id),
      snoozeLabel: "Ẩn hôm nay",
      snoozeUntil: today,
      sortDate: today,
      jarId: jar.id,
    };
  }

  if (jar.kind === "spend" && jar.monthIn > 0) {
    const fastSpend = jar.monthSpent > jar.monthIn * 1.2;
    const lowBalance = jar.balance <= jar.monthIn * 0.15;
    if (fastSpend || lowBalance) {
      return {
        key: `j:low:${jar.id}:${today.slice(0, 7)}`,
        kind: "warn",
        source: "jar",
        tone: "warn",
        tag: fastSpend ? "Chi nhanh hơn mức nạp" : "Hũ sắp hết",
        tagIcon: "warning",
        name: jar.name,
        icon: jar.icon ?? "savings",
        color: jar.color,
        period: `Tháng ${Number(today.slice(5, 7))}`,
        bigNum: vnd(jar.balance),
        bigText: "còn lại trong hũ",
        short: `Còn ${vnd(jar.balance)}`,
        sub: `Tháng này đã chi ${vnd(jar.monthSpent)} / nạp ${vnd(jar.monthIn)}.`,
        hint: "Cân nhắc chi chậm lại hoặc chuyển thêm từ hũ khác nếu cần.",
        hasBar: true,
        barPct: Math.min(100, Math.round((jar.monthSpent / jar.monthIn) * 100)),
        spent: vnd(jar.monthSpent),
        limit: vnd(jar.monthIn),
        act: "Xem chi tiết",
        actTarget: jarDetailTarget(jar.id),
        linkLabel: "Chuyển thêm vào hũ",
        linkTarget: {
          pathname: "/hu/form",
          params: { screen: "chuyen", to: jar.id },
        },
        snoozeLabel: "Ẩn hôm nay",
        snoozeUntil: today,
        sortDate: today,
        jarId: jar.id,
      };
    }
  }

  return null;
}

/** Mục tiêu trễ hạn → cảnh báo. */
export function goalLateAlert(goal: JarView, today: string): AlertItem | null {
  if (goal.kind !== "goal" || goal.status !== "active" || !goal.progress) {
    return null;
  }
  if (goal.progress.daysToDeadline >= 0) return null;
  const lateDays = Math.abs(goal.progress.daysToDeadline);
  return {
    key: `g:late:${goal.id}`,
    kind: "warn",
    source: "jar",
    tone: "warn",
    tag: "Mục tiêu trễ hạn",
    tagIcon: "flag",
    name: goal.name,
    icon: goal.icon ?? "flag",
    color: goal.color,
    period: goal.deadline ? `Hạn ${dm(goal.deadline)}` : "Trễ hạn",
    bigNum: vnd(goal.progress.remaining),
    bigText: `còn thiếu · trễ ${lateDays} ngày`,
    short: `Trễ ${lateDays} ngày · thiếu ${vnd(goal.progress.remaining)}`,
    sub: `Đang có ${vnd(goal.balance)} / mục tiêu ${vnd(goal.progress.target)}.`,
    hint: "Tăng % trích mỗi lần nạp hoặc lùi hạn mục tiêu để tiếp tục theo dõi.",
    hasBar: true,
    barPct: Math.min(100, Math.round(goal.progress.pct)),
    spent: vnd(goal.balance),
    limit: vnd(goal.progress.target),
    act: "Chỉnh mục tiêu",
    actTarget: {
      pathname: "/hu/form",
      params: { screen: "muc-tieu", id: goal.id },
    },
    linkLabel: "Xem hũ mục tiêu",
    linkTarget: jarDetailTarget(goal.id),
    snoozeLabel: "Ẩn hôm nay",
    snoozeUntil: today,
    sortDate: goal.deadline ?? today,
    jarId: goal.id,
  };
}

/** Khoản thu chưa chia > 3 ngày → cảnh báo. */
export function unallocatedIncomeAlert(
  item: UnallocatedIncome,
  today: string,
): AlertItem | null {
  const txDay = item.transaction.occurredAt.slice(0, 10);
  const age = daysBetween(txDay, today);
  if (age <= 3) return null;
  return {
    key: `inc:unalloc:${item.transaction.id}`,
    kind: "warn",
    source: "jar",
    tone: "warn",
    tag: "Thu nhập chưa chia",
    tagIcon: "call_split",
    name: item.transaction.category.name,
    icon: item.transaction.category.icon ?? "south_west",
    color: item.transaction.category.color,
    period: `${dm(txDay)} · ${age} ngày trước`,
    bigNum: vnd(item.transaction.amount),
    bigText: "đang nằm ở Chưa chia",
    short: `Chưa chia ${vnd(item.transaction.amount)} (${age} ngày)`,
    sub: `Khoản thu ngày ${dm(txDay)} đã có công thức nhưng chưa bấm Chia.`,
    hint: "Bấm Chia ngay để tiền vào đúng các hũ theo công thức.",
    hasBar: false,
    barPct: 0,
    spent: "",
    limit: "",
    act: "Chia ngay",
    actTarget: {
      pathname: "/hu",
      params: { splitTx: item.transaction.id },
    },
    linkLabel: "Mở tab Hũ",
    linkTarget: { pathname: "/hu" },
    snoozeLabel: "Ẩn hôm nay",
    snoozeUntil: today,
    sortDate: txDay,
  };
}

export function loanAlert(l: LoanView, today: string): AlertItem | null {
  if (l.status !== "due_soon" && l.status !== "overdue") return null;
  if (l.dueDate === null || l.daysToDue === null) return null;
  const lend = l.direction === "lend";
  const overdue = l.status === "overdue";
  const days = l.daysToDue;
  const dueText = overdue
    ? `quá hạn ${Math.abs(days)} ngày`
    : days === 0
      ? `hẹn trả ${dm(l.dueDate)}, hôm nay`
      : `hẹn trả ${dm(l.dueDate)}, còn ${days} ngày`;
  const who = l.person;
  return {
    key: `l:${l.id}`,
    kind: "due",
    source: "loan",
    tone: overdue ? "err" : "warn",
    tag: overdue ? "Quá hạn trả" : "Sắp tới hạn trả",
    tagIcon: overdue ? "event_busy" : "event",
    name: `${who} · ${lend ? "cho mượn" : "đi mượn"}`,
    icon: "handshake",
    color: null,
    period: `Hạn ${dm(l.dueDate)}`,
    bigNum: vnd(l.outstanding),
    bigText: dueText,
    short: lend
      ? `Hẹn trả ${vnd(l.outstanding)} ngày ${dm(l.dueDate)}`
      : `Cần trả ${vnd(l.outstanding)} ngày ${dm(l.dueDate)}`,
    sub: lend
      ? `${who} còn nợ ${vnd(l.outstanding)}, ${dueText}.`
      : `Bạn còn nợ ${who} ${vnd(l.outstanding)}, ${dueText}.`,
    hint: lend
      ? `Khi ${who} trả, ghi lại ở đây. Trả một phần cũng được.`
      : "Khi bạn trả, ghi lại ở đây. Trả một phần cũng được.",
    hasBar: false,
    barPct: 0,
    spent: "",
    limit: "",
    act: lend ? "Ghi nhận trả" : "Ghi nhận đã trả",
    actTarget: loanTarget(l.id),
    linkLabel: "Xem khoản mượn",
    linkTarget: loanTarget(l.id),
    snoozeLabel: "Nhắc lại sau",
    snoozeUntil: today,
    sortDate: l.dueDate,
    loanId: l.id,
  };
}

export function sortAlerts(items: readonly AlertItem[]): AlertItem[] {
  return [...items].sort(
    (a, b) =>
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      a.sortDate.localeCompare(b.sortDate) ||
      a.name.localeCompare(b.name, "vi"),
  );
}

export function collectAlerts(input: {
  jars: readonly JarView[];
  unallocatedIncome: readonly UnallocatedIncome[];
  loans: readonly LoanView[];
  today: string;
}): AlertItem[] {
  const items: AlertItem[] = [];
  for (const j of input.jars) {
    const a = jarAlert(j, input.jars, input.today);
    if (a) items.push(a);
    for (const child of j.children) {
      const ca = goalLateAlert(child, input.today);
      if (ca) items.push(ca);
    }
    if (j.kind === "goal") {
      const ga = goalLateAlert(j, input.today);
      if (ga) items.push(ga);
    }
  }
  for (const u of input.unallocatedIncome) {
    const ua = unallocatedIncomeAlert(u, input.today);
    if (ua) items.push(ua);
  }
  for (const l of input.loans) {
    const la = loanAlert(l, input.today);
    if (la) items.push(la);
  }
  return sortAlerts(items);
}

export type SnoozeMap = Record<string, string>;

export function isSnoozed(map: SnoozeMap, key: string, today: string): boolean {
  const until = map[key];
  return until !== undefined && until >= today;
}

export function splitVisible(
  items: readonly AlertItem[],
  map: SnoozeMap,
  today: string,
): { visible: AlertItem[]; hidden: AlertItem[] } {
  const visible: AlertItem[] = [];
  const hidden: AlertItem[] = [];
  for (const it of items) {
    (isSnoozed(map, it.key, today) ? hidden : visible).push(it);
  }
  return { visible, hidden };
}

export function snooze(map: SnoozeMap, item: AlertItem): SnoozeMap {
  return { ...map, [item.key]: item.snoozeUntil };
}

export function unsnooze(
  map: SnoozeMap,
  items: readonly AlertItem[],
): SnoozeMap {
  const next = { ...map };
  for (const it of items) delete next[it.key];
  return next;
}

export function pruneSnoozed(map: SnoozeMap, today: string): SnoozeMap {
  const out: SnoozeMap = {};
  for (const [k, until] of Object.entries(map)) {
    if (until >= today) out[k] = until;
  }
  return out;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parseSnoozeMap(raw: string | null): SnoozeMap {
  if (raw === null) return {};
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null || Array.isArray(v)) return {};
    const out: SnoozeMap = {};
    for (const [k, until] of Object.entries(v)) {
      if (typeof until === "string" && DATE.test(until)) out[k] = until;
    }
    return out;
  } catch {
    return {};
  }
}

export function pickTop(
  visible: readonly AlertItem[],
  focusKey: string | null,
): { top: AlertItem | null; rest: AlertItem[] } {
  const top = visible.find((i) => i.key === focusKey) ?? visible[0] ?? null;
  return { top, rest: visible.filter((i) => i !== top) };
}

export function alertsSubtitle(count: number): string {
  return count > 0 ? `${count} mục cần chú ý` : "Mọi thứ ổn";
}

export function bellLabel(count: number): string {
  return count > 0
    ? `Cảnh báo, ${count} mục cần chú ý`
    : "Cảnh báo, không có mục nào";
}

export { tint };
