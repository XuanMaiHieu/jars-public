import {
  type BudgetView,
  type Category,
  formatVnDate,
  formatVnd,
  type LoanView,
  type MonthSummary,
  scopeMatcher,
  type Transaction,
} from "@jars/core";

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean | undefined;
}

export interface DiscordEmbed {
  title: string;
  description?: string | undefined;
  color: number;
  fields?: DiscordEmbedField[] | undefined;
  footer?: { text: string } | undefined;
}

export interface DiscordButtonComponent {
  type: 2;
  style: 1 | 2 | 3 | 4;
  label: string;
  custom_id: string;
}

export interface DiscordActionRow {
  type: 1;
  components: DiscordButtonComponent[];
}

export interface DiscordMessagePayload {
  content?: string | undefined;
  embeds?: DiscordEmbed[] | undefined;
  components?: DiscordActionRow[] | undefined;
}

export const DISCORD_COLORS = {
  inc: 0x4bd99a,
  exp: 0xff8e7e,
  warn: 0xff9447,
  err: 0xff6b6b,
  acc: 0xf5b83d,
  muted: 0x8c96a8,
} as const;

function vnDateTimeText(iso: string): string {
  return `${formatVnDate(iso, "time")} · ${formatVnDate(iso, "short")}`;
}

function formatBudgetLine(b: BudgetView): string {
  if (b.available === null) {
    return `• **${b.name}**: đã chi ${formatVnd(b.spent)}`;
  }
  const pct = Math.round(b.pct ?? 0);
  const rem = b.remaining ?? 0;
  const remText = rem < 0 ? `vượt ${formatVnd(-rem)}` : `còn ${formatVnd(rem)}`;
  const mark = b.status === "over" ? "🚨" : b.status === "warn" ? "⚠️" : "•";
  return `${mark} **${b.name}**: ${formatVnd(b.spent, { symbol: false })} / ${formatVnd(b.available)} (${pct}% · ${remText})`;
}

/** Noti 1: Thẻ xác nhận ngay sau khi nhập giao dịch 1 dòng hoặc qua /chi, /thu. */
export function buildTransactionConfirmPayload(input: {
  tx: Transaction;
  category: Category;
  balance: number | null;
  budgets: readonly BudgetView[];
  undone?: boolean | undefined;
}): DiscordMessagePayload {
  const { tx, category, balance, budgets, undone = false } = input;
  const isIncome = category.type === "income";
  const signedAmount = formatVnd(isIncome ? tx.amount : -tx.amount, {
    sign: "always",
  });
  const kindLabel = isIncome ? "Thu" : "Chi";

  if (undone) {
    return {
      embeds: [
        {
          title: `🗑️ Đã hoàn tác ${kindLabel} · ${signedAmount}`,
          color: DISCORD_COLORS.muted,
          fields: [
            { name: "Danh mục", value: category.name, inline: true },
            {
              name: "Thời gian",
              value: vnDateTimeText(tx.occurredAt),
              inline: true,
            },
            ...(tx.note
              ? [{ name: "Ghi chú", value: tx.note, inline: false }]
              : []),
            {
              name: "Số dư hiện tại",
              value: balance === null ? "Chưa chốt số dư" : formatVnd(balance),
              inline: false,
            },
          ],
        },
      ],
      components: [
        {
          type: 1,
          components: [
            {
              type: 2,
              style: 3,
              label: "↩️ Khôi phục",
              custom_id: `restore_tx:${tx.id}`,
            },
          ],
        },
      ],
    };
  }

  const related = !isIncome
    ? budgets
        .filter(
          (b) =>
            b.deletedAt === null &&
            b.status !== "inactive" &&
            b.status !== "ended" &&
            scopeMatcher(b)(category.id),
        )
        .slice(0, 3)
    : [];

  const fields: DiscordEmbedField[] = [
    { name: "Danh mục", value: category.name, inline: true },
    {
      name: "Thời gian",
      value: vnDateTimeText(tx.occurredAt),
      inline: true,
    },
  ];
  if (tx.note) {
    fields.push({ name: "Ghi chú", value: tx.note, inline: false });
  }
  fields.push({
    name: "Số dư hiện tại",
    value: balance === null ? "Chưa chốt số dư" : formatVnd(balance),
    inline: false,
  });
  if (related.length > 0) {
    fields.push({
      name: "Ngân sách liên quan",
      value: related.map(formatBudgetLine).join("\n"),
      inline: false,
    });
  }

  return {
    embeds: [
      {
        title: `✅ Đã ghi ${kindLabel} · ${signedAmount}`,
        color: isIncome ? DISCORD_COLORS.inc : DISCORD_COLORS.exp,
        fields,
        footer: { text: "Tự đồng bộ lên Google Sheet sau ~3 giây" },
      },
    ],
    components: [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 4,
            label: "🗑️ Hoàn tác / Xoá",
            custom_id: `undo_tx:${tx.id}`,
          },
        ],
      },
    ],
  };
}

/** Noti 2: Cảnh báo tức thì khi giao dịch mới đẩy Ngân sách qua ngưỡng hoặc vượt hạn mức. */
export function buildBudgetThresholdAlertPayload(input: {
  budget: BudgetView;
  level: "warn" | "over";
}): DiscordMessagePayload {
  const { budget, level } = input;
  const avail = budget.available ?? 0;
  const pct = Math.round(budget.pct ?? 0);
  const remaining = budget.remaining ?? 0;
  const isOver = level === "over";
  const periodLabel = budget.current?.key ?? "";

  return {
    embeds: [
      {
        title: isOver
          ? `🚨 Vượt ngân sách: ${budget.name}`
          : `⚠️ Sắp chạm hạn mức: ${budget.name}`,
        color: isOver ? DISCORD_COLORS.err : DISCORD_COLORS.warn,
        description: isOver
          ? `Đã vượt **${formatVnd(Math.abs(Math.min(remaining, 0)))}** trong kỳ \`${periodLabel}\`.`
          : `Đã dùng **${pct}%** hạn mức (ngưỡng cảnh báo ${budget.alertPct}%). Còn **${formatVnd(Math.max(remaining, 0))}**.`,
        fields: [
          { name: "Đã chi", value: formatVnd(budget.spent), inline: true },
          { name: "Hạn mức", value: formatVnd(avail), inline: true },
          ...(budget.daysLeft !== null
            ? [
                {
                  name: "Kỳ còn",
                  value: `${budget.daysLeft} ngày`,
                  inline: true,
                },
              ]
            : []),
        ],
      },
    ],
  };
}

/** Noti 3: Nhắc định kỳ hằng ngày về Mượn · nợ sắp/quá hạn và Ngân sách vượt/sắp chạm. */
export function buildMorningCheckPayload(input: {
  today: string;
  loans: readonly LoanView[];
  budgets: readonly BudgetView[];
  includeOk?: boolean | undefined;
}): DiscordMessagePayload | null {
  const overdueLoans = input.loans.filter((l) => l.status === "overdue");
  const dueSoonLoans = input.loans.filter((l) => l.status === "due_soon");
  const overBudgets = input.budgets.filter((b) => b.status === "over");
  const warnBudgets = input.budgets.filter((b) => b.status === "warn");

  const hasIssues =
    overdueLoans.length > 0 ||
    dueSoonLoans.length > 0 ||
    overBudgets.length > 0 ||
    warnBudgets.length > 0;

  const dateDisplay = `${input.today.slice(8, 10)}/${input.today.slice(5, 7)}/${input.today.slice(0, 4)}`;

  if (!hasIssues) {
    if (!input.includeOk) return null;
    return {
      embeds: [
        {
          title: `✅ Kiểm tra ngày ${dateDisplay}`,
          color: DISCORD_COLORS.inc,
          description:
            "Không có khoản mượn · nợ quá/sắp hạn và chưa có ngân sách nào vượt hoặc chạm ngưỡng.",
        },
      ],
    };
  }

  const fields: DiscordEmbedField[] = [];
  if (overdueLoans.length > 0 || dueSoonLoans.length > 0) {
    const lines: string[] = [];
    for (const l of overdueLoans) {
      const dir = l.direction === "lend" ? "nợ bạn" : "bạn nợ";
      lines.push(
        `🔴 **${l.person}** (${dir} ${formatVnd(l.outstanding)}) — quá hạn ${Math.abs(l.daysToDue ?? 0)} ngày`,
      );
    }
    for (const l of dueSoonLoans) {
      const dir = l.direction === "lend" ? "nợ bạn" : "bạn nợ";
      const d = l.daysToDue === 0 ? "hôm nay" : `còn ${l.daysToDue ?? 0} ngày`;
      lines.push(
        `🟡 **${l.person}** (${dir} ${formatVnd(l.outstanding)}) — hẹn trả ${d}`,
      );
    }
    fields.push({
      name: "Mượn · nợ cần chú ý",
      value: lines.join("\n"),
      inline: false,
    });
  }

  if (overBudgets.length > 0 || warnBudgets.length > 0) {
    fields.push({
      name: "Ngân sách cần chú ý",
      value: [...overBudgets, ...warnBudgets].map(formatBudgetLine).join("\n"),
      inline: false,
    });
  }

  return {
    embeds: [
      {
        title: `🔔 Kiểm tra đầu ngày · ${dateDisplay}`,
        color:
          overdueLoans.length > 0 || overBudgets.length > 0
            ? DISCORD_COLORS.err
            : DISCORD_COLORS.warn,
        fields,
      },
    ],
  };
}

/** Noti 4: Tổng kết thu/chi cuối ngày + số dư hiện tại để đối chiếu. */
export function buildDailySummaryPayload(input: {
  today: string;
  todayIncome: number;
  todayExpense: number;
  todayTxCount: number;
  todayLoanCount: number;
  monthSummary: MonthSummary;
  balance: number | null;
}): DiscordMessagePayload {
  const dateDisplay = `${input.today.slice(8, 10)}/${input.today.slice(5, 7)}/${input.today.slice(0, 4)}`;
  const netToday = input.todayIncome - input.todayExpense;

  return {
    embeds: [
      {
        title: `📊 Tổng kết ngày ${dateDisplay}`,
        color: DISCORD_COLORS.acc,
        fields: [
          {
            name: "Thu hôm nay",
            value: formatVnd(input.todayIncome, { sign: "always" }),
            inline: true,
          },
          {
            name: "Chi hôm nay",
            value: formatVnd(-input.todayExpense, { sign: "always" }),
            inline: true,
          },
          {
            name: "Chênh lệch ngày",
            value: formatVnd(netToday, { sign: "always" }),
            inline: true,
          },
          {
            name: "Số giao dịch hôm nay",
            value:
              input.todayLoanCount > 0
                ? `${input.todayTxCount} thu/chi · ${input.todayLoanCount} mượn/nợ`
                : `${input.todayTxCount} giao dịch`,
            inline: false,
          },
          {
            name: "Luỹ kế tháng",
            value: `Thu ${formatVnd(input.monthSummary.income)} · Chi ${formatVnd(input.monthSummary.expense)}`,
            inline: false,
          },
          {
            name: "Số dư hiện tại (đối chiếu)",
            value:
              input.balance === null
                ? "Chưa chốt số dư"
                : formatVnd(input.balance),
            inline: false,
          },
        ],
      },
    ],
  };
}

export function buildHelpPayload(): DiscordMessagePayload {
  return {
    embeds: [
      {
        title: "🤖 Jars Bot — Nhập nhanh & Tra cứu",
        color: DISCORD_COLORS.acc,
        description:
          "Gõ **1 dòng** ngay trong kênh để ghi thu/chi hoặc tra cứu nhanh:",
        fields: [
          {
            name: "Nhập nhanh 1 dòng",
            value: [
              "• `ăn sáng 35k phở bò` → Chi 35.000 (Ăn sáng)",
              "• `50k cafe` hoặc `cafe 50` → Chi 50.000 (Cafe)",
              "• `+15tr lương tháng 11` → Thu 15.000.000",
              "• Có thể thêm `hôm qua`, `14/11`, `12:30`",
            ].join("\n"),
            inline: false,
          },
          {
            name: "Lệnh chữ & Slash Commands",
            value: [
              "• `số dư` (`sd`) / `/so-du` — xem số dư hiện tại",
              "• `tháng` (`tk`) / `/thang` — thu/chi tháng này",
              "• `ngân sách` (`ns`) / `/ngan-sach` — tiến độ ngân sách",
              "• `mượn nợ` (`mn`) / `/muon-no` — các khoản đang mở",
              "• `kiểm tra` / `/kiem-tra` — cảnh báo ngân sách & hạn trả",
              "• `tổng kết` / `/tong-ket` — thu/chi hôm nay & đối chiếu",
              "• `danh mục` (`dm`) — danh sách danh mục hiện có",
            ].join("\n"),
            inline: false,
          },
        ],
      },
    ],
  };
}
