import {
  formatVnDate,
  type IncomeRule,
  type JarDetail,
  type JarView,
  type Origin,
  type TransactionListItem,
} from "@jars/core";
import {
  bpsToPercentText,
  resolveJarVisual,
  signedVnd,
  vnd,
} from "./jar-shared";
import type { JarLedgerRow } from "./jars-logic";

export interface LedgerFlowItem {
  role: "TỪ" | "SANG";
  icon: string;
  color: string;
  name: string;
  beforeText: string;
  afterText: string | null;
  afterTone: "inc" | "tx2";
  deltaText: string;
  deltaTone: "inc" | "exp";
}

export interface LedgerSplitItem {
  jarId: string;
  name: string;
  color: string;
  ruleText: string;
  amountText: string;
  isCurrent: boolean;
}

export interface LedgerFactItem {
  label: string;
  value: string;
}

export type LedgerDetailAction =
  | {
      kind: "open-jar";
      icon: string;
      label: string;
      tone: "ghost" | "primary";
      jarId: string;
    }
  | {
      kind: "reverse-transfer";
      icon: string;
      label: string;
      tone: "ghost" | "primary";
      fromJarId: string;
      toJarId: string;
      amount: number;
      note: string;
    }
  | {
      kind: "open-tx";
      icon: string;
      label: string;
      tone: "ghost" | "primary";
      txId: string;
    }
  | {
      kind: "resplit-income";
      icon: string;
      label: string;
      tone: "ghost" | "primary";
      txId: string;
      categoryName: string;
      amount: number;
    }
  | {
      kind: "change-expense-jar";
      icon: string;
      label: string;
      tone: "ghost" | "primary";
      txId: string;
      categoryId: string;
      categoryName: string;
    }
  | {
      kind: "close";
      icon: string;
      label: string;
      tone: "ghost" | "primary";
    };

export interface LedgerDetailModel {
  kindLabel: string;
  heroIcon: string;
  heroColor: string;
  heroIsPositive: boolean;
  heroIsCategory: boolean;
  title: string;
  amountText: string;
  amountTone: "inc" | "exp";
  whenText: string;
  flow: LedgerFlowItem[];
  splitTitle: string | null;
  split: LedgerSplitItem[];
  note: string | null;
  facts: LedgerFactItem[];
  actions: LedgerDetailAction[];
}

const ORIGIN_LABEL: Record<Origin, string> = {
  web: "Web",
  android: "Android",
  import: "Nhập liệu",
};

/** `"Thứ Ba, 01/12/2026 · 10:12"`. */
export function formatLedgerFullWhen(iso: string): string {
  const dayHeader = formatVnDate(iso, "day-header");
  const yearSuffix = formatVnDate(iso, "short").slice(5);
  const time = formatVnDate(iso, "time");
  return `${dayHeader}${yearSuffix} · ${time}`;
}

/** `"Web · 10:12 01/12"`. */
export function formatOriginStamp(origin: Origin, updatedAt: string): string {
  const time = formatVnDate(updatedAt, "time");
  const dmText = formatVnDate(updatedAt, "short").slice(0, 5);
  return `${ORIGIN_LABEL[origin]} · ${time} ${dmText}`;
}

/** Ghi chú điền sẵn khi bấm "Chuyển ngược lại". */
export function buildReverseTransferNote(note: string | null): string {
  const clean = note?.trim() ?? "";
  if (!clean) return "Hoàn lại";
  return `Hoàn lại: ${clean}`.slice(0, 200);
}

function peerVisual(
  jarId: string,
  peerMeta:
    | { jarName?: string; jarIcon?: string | null; jarColor?: string | null }
    | undefined,
  allJarsById: ReadonlyMap<string, JarView>,
  fallbackColor: string,
): { name: string; icon: string; color: string; open: boolean } {
  const openJar = allJarsById.get(jarId);
  if (openJar) {
    const v = resolveJarVisual(openJar, fallbackColor);
    return { name: openJar.name, icon: v.icon, color: v.color, open: true };
  }
  return {
    name: peerMeta?.jarName ?? "Hũ khác",
    icon: peerMeta?.jarIcon ?? "savings",
    color: peerMeta?.jarColor ?? fallbackColor,
    open: false,
  };
}

function matchIncomeRule(
  rules: readonly IncomeRule[],
  categoryId: string,
): IncomeRule | null {
  return (
    rules.find((r) => r.categoryIds.includes(categoryId)) ??
    rules.find((r) => r.categoryIds.length === 0) ??
    null
  );
}

function ruleLabelForJar(
  rule: IncomeRule | null,
  jarId: string,
  jarKind?: JarView["kind"],
): string {
  if (jarKind === "goal") return "mục tiêu";
  const line = rule?.lines.find((l) => l.jarId === jarId);
  if (!line) return "";
  if (line.kind === "fixed") return "cố định";
  if (line.kind === "percent") return bpsToPercentText(line.value);
  return "phần còn lại";
}

export interface BuildLedgerDetailInput {
  row: JarLedgerRow;
  jar: JarDetail;
  allJarsById: ReadonlyMap<string, JarView>;
  incomeTransactionsById?: ReadonlyMap<string, TransactionListItem>;
  incomeRules?: readonly IncomeRule[];
  fallbackColor: string;
  neutralColor: string;
  incomeColor: string;
}

/** Dựng model hiển thị đầy đủ cho sheet/dialog "Chi tiết biến động" theo 5 loại. */
export function buildLedgerDetailModel({
  row,
  jar,
  allJarsById,
  incomeTransactionsById,
  incomeRules = [],
  fallbackColor,
  neutralColor,
  incomeColor,
}: BuildLedgerDetailInput): LedgerDetailModel {
  const currentVisual = resolveJarVisual(jar, fallbackColor);
  const currentJarLabel = `${jar.name} (hũ này)`;
  const whenText = formatLedgerFullWhen(row.occurredAt);
  const originFact: LedgerFactItem = {
    label: "Ghi từ",
    value: formatOriginStamp(row.origin, row.updatedAt),
  };
  const afterBalanceFact: LedgerFactItem = {
    label: "Số dư hũ sau biến động",
    value: vnd(row.balanceAfter),
  };
  const cleanNote = row.note?.trim() ? row.note.trim() : null;

  // 1. Dòng chi
  if (row.kind === "expense") {
    const catColor = row.color ?? fallbackColor;
    const txId = row.transactionId ?? "";
    const categoryId = row.categoryId ?? "";
    return {
      kindLabel: "Khoản chi",
      heroIcon: row.icon,
      heroColor: catColor,
      heroIsPositive: false,
      heroIsCategory: true,
      title: row.title,
      amountText: row.amountText,
      amountTone: "exp",
      whenText,
      flow: [
        {
          role: "TỪ",
          icon: currentVisual.icon,
          color: currentVisual.color,
          name: currentJarLabel,
          beforeText: vnd(row.balanceBefore),
          afterText: vnd(row.balanceAfter),
          afterTone: "tx2",
          deltaText: row.amountText,
          deltaTone: "exp",
        },
      ],
      splitTitle: null,
      split: [],
      note: cleanNote,
      facts: [
        { label: "Danh mục", value: row.title },
        {
          label: "Tính vào hũ",
          value: row.overridden
            ? `${jar.name} · gắn riêng`
            : `${jar.name} · theo danh mục`,
        },
        afterBalanceFact,
        originFact,
      ],
      actions: [
        {
          kind: "change-expense-jar",
          icon: "swap_horiz",
          label: "Đổi hũ",
          tone: "ghost",
          txId,
          categoryId,
          categoryName: row.title,
        },
        {
          kind: "open-tx",
          icon: "edit",
          label: "Sửa giao dịch",
          tone: "primary",
          txId,
        },
      ],
    };
  }

  // 2. Chuyển giữa hũ
  if (row.entryKind === "transfer") {
    const peer = row.peers[0];
    const peerInfo = peer
      ? peerVisual(peer.jarId, peer, allJarsById, fallbackColor)
      : { name: "Hũ khác", icon: "savings", color: fallbackColor, open: false };
    const isIncoming = row.amount >= 0;
    const title = isIncoming
      ? `Nhận chuyển từ ${peerInfo.name}`
      : `Chuyển sang ${peerInfo.name}`;
    const currentFlow: LedgerFlowItem = {
      role: isIncoming ? "SANG" : "TỪ",
      icon: currentVisual.icon,
      color: currentVisual.color,
      name: currentJarLabel,
      beforeText: vnd(row.balanceBefore),
      afterText: vnd(row.balanceAfter),
      afterTone: isIncoming ? "inc" : "tx2",
      deltaText: row.amountText,
      deltaTone: isIncoming ? "inc" : "exp",
    };
    const peerDelta = peer ? peer.amount : -row.amount;
    const peerFlow: LedgerFlowItem = {
      role: isIncoming ? "TỪ" : "SANG",
      icon: peerInfo.icon,
      color: peerInfo.color,
      name: peerInfo.name,
      beforeText: "",
      afterText: null,
      afterTone: isIncoming ? "tx2" : "inc",
      deltaText: signedVnd(peerDelta),
      deltaTone: peerDelta >= 0 ? "inc" : "exp",
    };

    const actions: LedgerDetailAction[] =
      peer && peerInfo.open
        ? [
            {
              kind: "open-jar",
              icon: "open_in_new",
              label: `Mở ${peerInfo.name}`,
              tone: "ghost",
              jarId: peer.jarId,
            },
            {
              kind: "reverse-transfer",
              icon: "undo",
              label: "Chuyển ngược lại",
              tone: "primary",
              fromJarId: isIncoming ? jar.id : peer.jarId,
              toJarId: isIncoming ? peer.jarId : jar.id,
              amount: Math.abs(row.amount),
              note: buildReverseTransferNote(cleanNote),
            },
          ]
        : [
            {
              kind: "close",
              icon: "check",
              label: "Xong",
              tone: "primary",
            },
          ];

    return {
      kindLabel: "Chuyển giữa hũ",
      heroIcon: "swap_horiz",
      heroColor: incomeColor,
      heroIsPositive: isIncoming,
      heroIsCategory: false,
      title,
      amountText: row.amountText,
      amountTone: isIncoming ? "inc" : "exp",
      whenText,
      flow: isIncoming ? [peerFlow, currentFlow] : [currentFlow, peerFlow],
      splitTitle: null,
      split: [],
      note: cleanNote,
      facts: [afterBalanceFact, originFact],
      actions,
    };
  }

  // 3. Nạp từ thu nhập
  if (row.entryKind === "allocate") {
    const sourceTx = row.sourceTxId
      ? incomeTransactionsById?.get(row.sourceTxId)
      : undefined;
    const matchedRule = sourceTx
      ? matchIncomeRule(incomeRules, sourceTx.categoryId)
      : null;
    const sourceCatName = sourceTx?.category.name ?? null;
    const sourceTotal =
      sourceTx?.amount ??
      row.amount + row.peers.reduce((s, p) => s + p.amount, 0);
    const sourceTime = sourceTx
      ? `${formatVnDate(sourceTx.occurredAt, "short").slice(0, 5)} ${formatVnDate(sourceTx.occurredAt, "time")}`
      : `${formatVnDate(row.occurredAt, "short").slice(0, 5)} ${formatVnDate(row.occurredAt, "time")}`;

    const splitItems: LedgerSplitItem[] = [
      ...row.peers.map((p) => {
        const pv = peerVisual(p.jarId, p, allJarsById, fallbackColor);
        return {
          jarId: p.jarId,
          name: pv.name,
          color: pv.color,
          ruleText: ruleLabelForJar(
            matchedRule,
            p.jarId,
            allJarsById.get(p.jarId)?.kind,
          ),
          amountText: vnd(p.amount),
          isCurrent: false,
        };
      }),
      {
        jarId: jar.id,
        name: jar.name,
        color: currentVisual.color,
        ruleText: ruleLabelForJar(matchedRule, jar.id, jar.kind),
        amountText: vnd(row.amount),
        isCurrent: true,
      },
    ];

    const facts: LedgerFactItem[] = [];
    if (matchedRule) {
      facts.push({ label: "Công thức", value: matchedRule.name });
    }
    facts.push(afterBalanceFact, originFact);

    const actions: LedgerDetailAction[] = row.sourceTxId
      ? [
          {
            kind: "open-tx",
            icon: "receipt_long",
            label: "Xem khoản thu",
            tone: "ghost",
            txId: row.sourceTxId,
          },
          {
            kind: "resplit-income",
            icon: "call_split",
            label: "Chia lại",
            tone: "primary",
            txId: row.sourceTxId,
            categoryName: sourceCatName ?? "Khoản thu",
            amount: sourceTotal,
          },
        ]
      : [
          {
            kind: "close",
            icon: "check",
            label: "Xong",
            tone: "primary",
          },
        ];

    return {
      kindLabel: "Nạp từ thu nhập",
      heroIcon: "call_split",
      heroColor: incomeColor,
      heroIsPositive: true,
      heroIsCategory: false,
      title: sourceCatName ? `Nạp từ ${sourceCatName}` : "Nạp từ thu nhập",
      amountText: row.amountText,
      amountTone: "inc",
      whenText,
      flow: [
        {
          role: "TỪ",
          icon: sourceTx?.category.icon ?? "payments",
          color: sourceTx?.category.color ?? incomeColor,
          name: sourceCatName
            ? `${sourceCatName} · khoản thu ${vnd(sourceTotal)}`
            : `Khoản thu ${vnd(sourceTotal)}`,
          beforeText: `Thu ${sourceTime} · đã chia hết`,
          afterText: null,
          afterTone: "tx2",
          deltaText: "",
          deltaTone: "inc",
        },
        {
          role: "SANG",
          icon: currentVisual.icon,
          color: currentVisual.color,
          name: currentJarLabel,
          beforeText: vnd(row.balanceBefore),
          afterText: vnd(row.balanceAfter),
          afterTone: "inc",
          deltaText: row.amountText,
          deltaTone: "inc",
        },
      ],
      splitTitle: "Khoản thu này đã chia vào",
      split: splitItems,
      note: cleanNote,
      facts,
      actions,
    };
  }

  // 4. Chia số dư ban đầu (seed)
  if (row.entryKind === "seed") {
    const seedTotal = row.amount + row.peers.reduce((s, p) => s + p.amount, 0);
    const splitItems: LedgerSplitItem[] = [
      ...row.peers.map((p) => {
        const pv = peerVisual(p.jarId, p, allJarsById, fallbackColor);
        const peerKind = allJarsById.get(p.jarId)?.kind;
        return {
          jarId: p.jarId,
          name: pv.name,
          color: pv.color,
          ruleText: peerKind === "saving" ? "phần còn lại" : "",
          amountText: vnd(p.amount),
          isCurrent: false,
        };
      }),
      {
        jarId: jar.id,
        name: jar.name,
        color: currentVisual.color,
        ruleText: jar.kind === "saving" ? "phần còn lại" : "",
        amountText: vnd(row.amount),
        isCurrent: true,
      },
    ];

    return {
      kindLabel: "Khởi tạo Hũ",
      heroIcon: "inbox",
      heroColor: incomeColor,
      heroIsPositive: true,
      heroIsCategory: false,
      title: "Chia số dư ban đầu",
      amountText: row.amountText,
      amountTone: "inc",
      whenText,
      flow: [
        {
          role: "TỪ",
          icon: "inbox",
          color: neutralColor,
          name: "Chưa chia",
          beforeText: vnd(seedTotal),
          afterText: "0",
          afterTone: "tx2",
          deltaText: "",
          deltaTone: "inc",
        },
        {
          role: "SANG",
          icon: currentVisual.icon,
          color: currentVisual.color,
          name: currentJarLabel,
          beforeText: vnd(row.balanceBefore),
          afterText: vnd(row.balanceAfter),
          afterTone: "inc",
          deltaText: row.amountText,
          deltaTone: "inc",
        },
      ],
      splitTitle: `Số dư ${vnd(seedTotal)} đã chia vào`,
      split: splitItems,
      note: cleanNote,
      facts: [
        {
          label: "Bắt đầu tính chi từ",
          value: formatVnDate(`${jar.startDate}T00:00:00+07:00`, "short"),
        },
        afterBalanceFact,
        originFact,
      ],
      actions: [
        {
          kind: "close",
          icon: "check",
          label: "Xong",
          tone: "primary",
        },
      ],
    };
  }

  // 5. Trả về Chưa chia (release)
  return {
    kindLabel: "Trả về Chưa chia",
    heroIcon: "inbox",
    heroColor: neutralColor,
    heroIsPositive: false,
    heroIsCategory: false,
    title: "Trả về Chưa chia",
    amountText: row.amountText,
    amountTone: "exp",
    whenText,
    flow: [
      {
        role: "TỪ",
        icon: currentVisual.icon,
        color: currentVisual.color,
        name: currentJarLabel,
        beforeText: vnd(row.balanceBefore),
        afterText: vnd(row.balanceAfter),
        afterTone: "tx2",
        deltaText: row.amountText,
        deltaTone: "exp",
      },
      {
        role: "SANG",
        icon: "inbox",
        color: neutralColor,
        name: "Chưa chia",
        beforeText: "",
        afterText: null,
        afterTone: "inc",
        deltaText: signedVnd(Math.abs(row.amount)),
        deltaTone: "inc",
      },
    ],
    splitTitle: null,
    split: [],
    note: cleanNote,
    facts: [afterBalanceFact, originFact],
    actions: [
      {
        kind: "close",
        icon: "check",
        label: "Xong",
        tone: "primary",
      },
    ],
  };
}
