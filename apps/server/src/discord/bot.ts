import {
  formatVnDate,
  formatVnd,
  type JarsDb,
  type LocalDataService,
  monthOf,
  type Transaction,
  toVnIso,
} from "@jars/core";
import { meta } from "@jars/db";
import { eq } from "drizzle-orm";
import type { DiscordConfig } from "./config";
import {
  buildBudgetThresholdAlertPayload,
  buildDailySummaryPayload,
  buildHelpPayload,
  buildMorningCheckPayload,
  buildTransactionConfirmPayload,
  DISCORD_COLORS,
  type DiscordMessagePayload,
} from "./messages";
import { type DiscordCommandKind, parseDiscordInput } from "./quick-entry";

const DISCORD_API = "https://discord.com/api/v10";
const DISCORD_GATEWAY = "wss://gateway.discord.gg/?v=10&encoding=json";
// Guilds (1) + GuildMessages (512) + DirectMessages (4096) + MessageContent (32768) = 37377
const INTENTS_WITH_CONTENT = 37377;
const INTENTS_WITHOUT_CONTENT = 4609;

export type FetchLike = typeof fetch;

export interface WebSocketLike {
  send(data: string): void;
  close(code?: number): void;
  addEventListener(
    type: "open" | "message" | "close" | "error",
    listener: (ev: { data?: unknown; code?: number }) => void,
  ): void;
}

export type WebSocketFactory = (url: string) => WebSocketLike;

export interface DiscordBotDeps {
  config: DiscordConfig;
  db: JarsDb;
  service: LocalDataService;
  onWrite?: (() => void) | undefined;
  fetchImpl?: FetchLike | undefined;
  wsFactory?: WebSocketFactory | undefined;
  now?: (() => Date) | undefined;
  log?: ((msg: string) => void) | undefined;
}

interface SlashOption {
  name: string;
  value?: string | number | boolean | undefined;
}

interface DiscordInteraction {
  id: string;
  token: string;
  type: number;
  guild_id?: string | undefined;
  channel_id?: string | undefined;
  member?: { user?: { id?: string | undefined } | undefined } | undefined;
  user?: { id?: string | undefined } | undefined;
  data?:
    | {
        name?: string | undefined;
        custom_id?: string | undefined;
        options?: SlashOption[] | undefined;
      }
    | undefined;
}

interface DiscordMessageEvent {
  id: string;
  channel_id: string;
  content: string;
  author?: { id?: string | undefined; bot?: boolean | undefined } | undefined;
}

const SLASH_COMMANDS = [
  {
    name: "chi",
    description: "Ghi nhanh một khoản chi (vd: ăn sáng 35k phở bò)",
    options: [
      {
        name: "noidung",
        description: "Danh mục + số tiền + ghi chú (vd: ăn sáng 35k phở bò)",
        type: 3,
        required: true,
      },
    ],
  },
  {
    name: "thu",
    description: "Ghi nhanh một khoản thu (vd: lương 15tr)",
    options: [
      {
        name: "noidung",
        description: "Danh mục + số tiền + ghi chú (vd: lương 15tr)",
        type: 3,
        required: true,
      },
    ],
  },
  { name: "so-du", description: "Xem số dư hiện tại" },
  { name: "thang", description: "Xem tổng kết thu/chi tháng hiện tại" },
  { name: "ngan-sach", description: "Xem tiến độ các ngân sách tháng" },
  { name: "muon-no", description: "Xem các khoản mượn · nợ đang mở" },
  {
    name: "kiem-tra",
    description: "Kiểm tra cảnh báo ngân sách và khoản mượn sắp/quá hạn",
  },
  {
    name: "tong-ket",
    description: "Tổng kết thu/chi hôm nay kèm số dư đối chiếu",
  },
  { name: "tro-giup", description: "Hướng dẫn cú pháp nhập nhanh Jars" },
];

export interface DiscordBotHandle {
  start(): void;
  stop(): void;
  notifyTransactionWrite(): Promise<void>;
  notifyTransactionCreated(tx: Transaction): Promise<void>;
  sendTestNotification(): Promise<{ ok: boolean; channelId: string | null }>;
  checkScheduledReports(): Promise<void>;
  processTextCommand(
    text: string,
    authorId?: string,
  ): Promise<DiscordMessagePayload | null>;
  processButtonInteraction(customId: string): Promise<DiscordMessagePayload>;
}

function getMeta(db: JarsDb, key: string): string | null {
  const row = db.select().from(meta).where(eq(meta.key, key)).get();
  return row ? row.value : null;
}

function setMeta(db: JarsDb, key: string, value: string): void {
  db.insert(meta)
    .values({ key, value })
    .onConflictDoUpdate({
      target: meta.key,
      set: { value },
    })
    .run();
}

function formatDayPrefix(iso: string): string {
  return toVnIso(iso).slice(0, 10);
}

/**
 * Discord Bot + Scheduler nhẹ chạy chung tiến trình `apps/server`:
 * - Gateway WebSocket v10 (Node 22 built-in WebSocket)
 * - Nhập nhanh 1 dòng deterministic + nút Hoàn tác/Khôi phục
 * - 4 loại thông báo kiểm tra: xác nhận ngay, cảnh báo ngân sách, nhắc đầu ngày, tổng kết cuối ngày.
 */
export function createDiscordBot(deps: DiscordBotDeps): DiscordBotHandle {
  const { config, db, service, onWrite } = deps;
  const fetchFn = deps.fetchImpl ?? globalThis.fetch;
  const makeWs: WebSocketFactory =
    deps.wsFactory ?? ((url) => new WebSocket(url) as unknown as WebSocketLike);
  const getNow = deps.now ?? (() => new Date());
  const log = deps.log ?? ((m: string) => console.log(`[discord] ${m}`));

  let stopped = false;
  let ws: WebSocketLike | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let scheduleTimer: ReturnType<typeof setInterval> | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let lastSeq: number | null = null;
  let useMessageContentIntent = true;
  let reconnectAttempt = 0;

  function currentIso(): string {
    return getNow().toISOString();
  }

  function currentVnDate(): string {
    return toVnIso(currentIso()).slice(0, 10);
  }

  function currentVnHm(): string {
    return formatVnDate(currentIso(), "time");
  }

  function isUserAllowed(userId: string | undefined): boolean {
    return userId !== undefined && config.allowedUserIds.includes(userId);
  }

  async function apiRequest(
    path: string,
    method: string,
    body?: unknown,
  ): Promise<Response | null> {
    if (!config.botToken) return null;
    try {
      const res = await fetchFn(`${DISCORD_API}${path}`, {
        method,
        headers: {
          Authorization: `Bot ${config.botToken}`,
          "Content-Type": "application/json",
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      const safePath = path.replace(
        /(\/interactions\/[^/]+\/)[^/]+(\/callback)/,
        "$1[redacted]$2",
      );
      if (!res.ok) {
        log(`API ${method} ${safePath} -> ${res.status}`);
      }
      return res;
    } catch (err) {
      log(`API ${method} lỗi: ${err instanceof Error ? err.name : "unknown"}`);
      return null;
    }
  }

  async function sendChannelOrWebhook(
    payload: DiscordMessagePayload,
    targetChannelId?: string,
  ): Promise<boolean> {
    const channel = targetChannelId ?? config.channelId;
    if (config.botToken && channel) {
      const res = await apiRequest(
        `/channels/${channel}/messages`,
        "POST",
        payload,
      );
      return Boolean(res?.ok);
    }
    if (config.webhookUrl) {
      try {
        const res = await fetchFn(config.webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: payload.content,
            embeds: payload.embeds,
          }),
        });
        if (!res.ok) log(`Webhook -> ${res.status}`);
        return res.ok;
      } catch (err) {
        log(`Webhook lỗi: ${err instanceof Error ? err.message : "unknown"}`);
        return false;
      }
    }
    return false;
  }

  async function checkBudgetAlerts(): Promise<void> {
    const today = currentVnDate();
    const budgets = await service.listBudgets({ anchor: today });
    for (const b of budgets) {
      if (b.deletedAt !== null || b.current === null) continue;
      if (b.status !== "warn" && b.status !== "over") continue;
      const metaKey = `discord_budget_alert:${b.id}:${b.current.key}`;
      const prev = getMeta(db, metaKey);
      const shouldNotify =
        (b.status === "warn" && prev === null) ||
        (b.status === "over" && prev !== "over");
      if (!shouldNotify) continue;

      setMeta(db, metaKey, b.status);
      const payload = buildBudgetThresholdAlertPayload({
        budget: b,
        level: b.status,
      });
      await sendChannelOrWebhook(payload);
    }
  }

  async function buildCommandResponse(
    command: DiscordCommandKind,
  ): Promise<DiscordMessagePayload> {
    const today = currentVnDate();
    const month = monthOf(currentIso());

    switch (command) {
      case "help":
        return buildHelpPayload();

      case "balance": {
        const info = await service.getBalance();
        const summary = await service.getMonthSummary(month);
        return {
          embeds: [
            {
              title: "💰 Số dư hiện tại",
              color: DISCORD_COLORS.acc,
              fields: [
                {
                  name: "Số dư",
                  value:
                    info.balance === null
                      ? "Chưa chốt số dư"
                      : formatVnd(info.balance),
                  inline: true,
                },
                {
                  name: `Thu − Chi (${month})`,
                  value: formatVnd(summary.balance, { sign: "always" }),
                  inline: true,
                },
              ],
            },
          ],
        };
      }

      case "month": {
        const s = await service.getMonthSummary(month);
        const bal = await service.getBalance();
        return {
          embeds: [
            {
              title: `📅 Tháng ${month}`,
              color: DISCORD_COLORS.acc,
              fields: [
                {
                  name: "Thu nhập",
                  value: formatVnd(s.income, { sign: "always" }),
                  inline: true,
                },
                {
                  name: "Chi tiêu",
                  value: formatVnd(-s.expense, { sign: "always" }),
                  inline: true,
                },
                {
                  name: "Chênh lệch",
                  value: formatVnd(s.balance, { sign: "always" }),
                  inline: true,
                },
                {
                  name: "Số dư hiện tại",
                  value:
                    bal.balance === null
                      ? "Chưa chốt số dư"
                      : formatVnd(bal.balance),
                  inline: false,
                },
              ],
            },
          ],
        };
      }

      case "budgets": {
        const list = await service.listBudgets({ anchor: today });
        const active = list.filter(
          (b) => b.status !== "ended" && b.status !== "inactive",
        );
        if (active.length === 0) {
          return {
            embeds: [
              {
                title: "📊 Ngân sách",
                color: DISCORD_COLORS.muted,
                description: "Chưa có ngân sách nào đang chạy.",
              },
            ],
          };
        }
        return {
          embeds: [
            {
              title: `📊 Ngân sách đang chạy (${active.length})`,
              color: DISCORD_COLORS.acc,
              description: active
                .slice(0, 8)
                .map((b) => {
                  const pct = Math.round(b.pct ?? 0);
                  const mark =
                    b.status === "over"
                      ? "🚨"
                      : b.status === "warn"
                        ? "⚠️"
                        : "•";
                  return `${mark} **${b.name}**: ${formatVnd(b.spent, { symbol: false })} / ${formatVnd(b.available ?? 0)} (${pct}%)`;
                })
                .join("\n"),
            },
          ],
        };
      }

      case "loans": {
        const loans = (await service.listLoans()).filter(
          (l) => l.status !== "settled",
        );
        if (loans.length === 0) {
          return {
            embeds: [
              {
                title: "🤝 Mượn · nợ",
                color: DISCORD_COLORS.inc,
                description: "Không có khoản mượn · nợ nào đang mở.",
              },
            ],
          };
        }
        return {
          embeds: [
            {
              title: `🤝 Mượn · nợ đang mở (${loans.length})`,
              color: DISCORD_COLORS.acc,
              description: loans
                .slice(0, 8)
                .map((l) => {
                  const dir = l.direction === "lend" ? "nợ bạn" : "bạn nợ";
                  const due = l.dueDate ? ` · hẹn ${l.dueDate}` : "";
                  return `• **${l.person}** (${dir}): **${formatVnd(l.outstanding)}**${due}`;
                })
                .join("\n"),
            },
          ],
        };
      }

      case "check": {
        const [loans, budgets] = await Promise.all([
          service.listLoans(),
          service.listBudgets({ anchor: today }),
        ]);
        return (
          buildMorningCheckPayload({
            today,
            loans,
            budgets,
            includeOk: true,
          }) ?? buildHelpPayload()
        );
      }

      case "summary": {
        return await buildDailySummaryForToday(today);
      }

      case "categories": {
        const cats = (await service.listCategories()).filter(
          (c) => c.deletedAt === null,
        );
        const exp = cats.filter((c) => c.type === "expense").map((c) => c.name);
        const inc = cats.filter((c) => c.type === "income").map((c) => c.name);
        return {
          embeds: [
            {
              title: "🏷️ Danh mục hiện có",
              color: DISCORD_COLORS.acc,
              fields: [
                {
                  name: `Chi (${exp.length})`,
                  value: exp.join(", ") || "Không có",
                  inline: false,
                },
                {
                  name: `Thu (${inc.length})`,
                  value: inc.join(", ") || "Không có",
                  inline: false,
                },
              ],
            },
          ],
        };
      }
    }
  }

  async function buildDailySummaryForToday(
    today: string,
  ): Promise<DiscordMessagePayload> {
    const month = today.slice(0, 7);
    const [txs, loanEntries, monthSummary, bal] = await Promise.all([
      service.listTransactions({ month }),
      service.listLoanEntries({ month }),
      service.getMonthSummary(month),
      service.getBalance(),
    ]);
    const todayTxs = txs.filter((t) => formatDayPrefix(t.occurredAt) === today);
    const todayLoans = loanEntries.filter(
      (e) => formatDayPrefix(e.occurredAt) === today,
    );
    let todayIncome = 0;
    let todayExpense = 0;
    for (const t of todayTxs) {
      if (t.category.type === "income") todayIncome += t.amount;
      else todayExpense += t.amount;
    }
    return buildDailySummaryPayload({
      today,
      todayIncome,
      todayExpense,
      todayTxCount: todayTxs.length,
      todayLoanCount: todayLoans.length,
      monthSummary,
      balance: bal.balance,
    });
  }

  async function processTextCommand(
    text: string,
    authorId?: string,
  ): Promise<DiscordMessagePayload | null> {
    if (!isUserAllowed(authorId)) return null;
    const cats = await service.listCategories();
    const parsed = parseDiscordInput(text, cats, currentIso());

    if (parsed.kind === "command") {
      return buildCommandResponse(parsed.command);
    }

    if (parsed.kind === "invalid") {
      return {
        embeds: [
          {
            title: "❓ Chưa hiểu dòng này",
            color: DISCORD_COLORS.warn,
            description: parsed.reason,
          },
        ],
      };
    }

    if (parsed.kind === "ambiguous_category") {
      const hint =
        parsed.suggestions.length > 0
          ? `Gợi ý danh mục: ${parsed.suggestions.map((c) => `\`${c.name}\``).join(", ")}`
          : "Chưa tìm thấy danh mục phù hợp. Gõ `danh mục` để xem danh sách.";
      return {
        embeds: [
          {
            title: "❓ Chưa rõ danh mục",
            color: DISCORD_COLORS.warn,
            description: `Số tiền nhận được: **${formatVnd(parsed.amount)}**${parsed.query ? ` (từ "${parsed.query}")` : ""}.\n${hint}`,
          },
        ],
      };
    }

    const tx = await service.createTransaction({
      categoryId: parsed.category.id,
      amount: parsed.amount,
      occurredAt: parsed.occurredAt,
      note: parsed.note,
    });
    try {
      onWrite?.();
    } catch {
      // ignore scheduler notification failure
    }
    await checkBudgetAlerts();

    const [bal, budgets] = await Promise.all([
      service.getBalance(),
      service.listBudgets({ anchor: formatDayPrefix(parsed.occurredAt) }),
    ]);

    return buildTransactionConfirmPayload({
      tx,
      category: parsed.category,
      balance: bal.balance,
      budgets,
    });
  }

  async function processButtonInteraction(
    customId: string,
  ): Promise<DiscordMessagePayload> {
    const [action, txId] = customId.split(":");
    if (!txId) {
      return { content: "Thao tác không hợp lệ." };
    }

    if (action === "undo_tx") {
      await service.deleteTransaction(txId);
      try {
        onWrite?.();
      } catch {
        // ignore
      }
      const [bal, allCats] = await Promise.all([
        service.getBalance(),
        service.listCategories({ includeDeleted: true }),
      ]);
      // Tìm lại thông tin cơ bản qua searchTransactions hoặc hiển thị tối giản
      const found = (
        await service.searchTransactions({ limit: 200 })
      ).items.find((i) => i.id === txId);
      if (found) {
        const cat = allCats.find((c) => c.id === found.categoryId);
        if (cat) {
          return buildTransactionConfirmPayload({
            tx: found,
            category: cat,
            balance: bal.balance,
            budgets: [],
            undone: true,
          });
        }
      }
      return {
        embeds: [
          {
            title: "🗑️ Đã hoàn tác giao dịch",
            color: DISCORD_COLORS.muted,
            fields: [
              {
                name: "Số dư hiện tại",
                value:
                  bal.balance === null
                    ? "Chưa chốt số dư"
                    : formatVnd(bal.balance),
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
                custom_id: `restore_tx:${txId}`,
              },
            ],
          },
        ],
      };
    }

    if (action === "restore_tx") {
      const tx = await service.restoreTransaction(txId);
      try {
        onWrite?.();
      } catch {
        // ignore
      }
      const [bal, cats, budgets] = await Promise.all([
        service.getBalance(),
        service.listCategories({ includeDeleted: true }),
        service.listBudgets({ anchor: formatDayPrefix(tx.occurredAt) }),
      ]);
      const cat = cats.find((c) => c.id === tx.categoryId);
      if (cat) {
        return buildTransactionConfirmPayload({
          tx,
          category: cat,
          balance: bal.balance,
          budgets,
          undone: false,
        });
      }
      return {
        embeds: [
          {
            title: "✅ Đã khôi phục giao dịch",
            color: DISCORD_COLORS.inc,
          },
        ],
        components: [],
      };
    }

    return { content: "Thao tác không được hỗ trợ." };
  }

  async function handleInteraction(ix: DiscordInteraction): Promise<void> {
    const userId = ix.member?.user?.id ?? ix.user?.id;
    if (
      !ix.guild_id ||
      !config.channelId ||
      ix.channel_id !== config.channelId ||
      !isUserAllowed(userId)
    ) {
      await apiRequest(`/interactions/${ix.id}/${ix.token}/callback`, "POST", {
        type: 4,
        data: {
          content: "Bạn không có quyền dùng bot này.",
          flags: 64,
        },
      });
      return;
    }

    // Component button click
    if (ix.type === 3 && ix.data?.custom_id) {
      try {
        const updated = await processButtonInteraction(ix.data.custom_id);
        await apiRequest(
          `/interactions/${ix.id}/${ix.token}/callback`,
          "POST",
          {
            type: 7,
            data: updated,
          },
        );
      } catch (err) {
        await apiRequest(
          `/interactions/${ix.id}/${ix.token}/callback`,
          "POST",
          {
            type: 4,
            data: {
              content: `Lỗi: ${err instanceof Error ? err.message : "Không thực hiện được."}`,
              flags: 64,
            },
          },
        );
      }
      return;
    }

    // Slash command
    if (ix.type === 2 && ix.data?.name) {
      const name = ix.data.name;
      const optText = String(
        ix.data.options?.find((o) => o.name === "noidung")?.value ?? "",
      );
      let payload: DiscordMessagePayload | null = null;
      if (name === "chi") {
        payload = await processTextCommand(optText, userId);
      } else if (name === "thu") {
        const prefixed = optText.trim().startsWith("+")
          ? optText
          : `+${optText}`;
        payload = await processTextCommand(prefixed, userId);
      } else {
        const map: Record<string, DiscordCommandKind> = {
          "so-du": "balance",
          thang: "month",
          "ngan-sach": "budgets",
          "muon-no": "loans",
          "kiem-tra": "check",
          "tong-ket": "summary",
          "tro-giup": "help",
        };
        const cmd = map[name];
        if (cmd) payload = await buildCommandResponse(cmd);
      }
      if (payload) {
        await apiRequest(
          `/interactions/${ix.id}/${ix.token}/callback`,
          "POST",
          {
            type: 4,
            data: payload,
          },
        );
      }
    }
  }

  async function handleMessageCreate(msg: DiscordMessageEvent): Promise<void> {
    if (msg.author?.bot) return;
    if (!config.channelId || msg.channel_id !== config.channelId) return;
    const text = msg.content?.trim();
    if (!text) return;
    const payload = await processTextCommand(text, msg.author?.id);
    if (payload) {
      await sendChannelOrWebhook(payload, msg.channel_id);
    }
  }

  async function checkScheduledReports(): Promise<void> {
    const today = currentVnDate();
    const hm = currentVnHm();

    if (
      config.morningReportTime !== null &&
      isWithinScheduleWindow(hm, config.morningReportTime)
    ) {
      const sentMorning = getMeta(db, "discord_morning_sent_day");
      if (sentMorning !== today) {
        const [loans, budgets] = await Promise.all([
          service.listLoans(),
          service.listBudgets({ anchor: today }),
        ]);
        const payload = buildMorningCheckPayload({
          today,
          loans,
          budgets,
          includeOk: false,
        });
        if (payload) {
          if (await sendChannelOrWebhook(payload))
            setMeta(db, "discord_morning_sent_day", today);
        }
      }
    }

    if (
      config.dailySummaryTime !== null &&
      isWithinScheduleWindow(hm, config.dailySummaryTime)
    ) {
      const sentEod = getMeta(db, "discord_eod_sent_day");
      if (sentEod !== today) {
        const payload = await buildDailySummaryForToday(today);
        if (await sendChannelOrWebhook(payload))
          setMeta(db, "discord_eod_sent_day", today);
      }
    }
  }

  function isWithinScheduleWindow(nowHm: string, scheduledHm: string): boolean {
    const [nowHour = 0, nowMinute = 0] = nowHm.split(":").map(Number);
    const [scheduledHour = 0, scheduledMinute = 0] = scheduledHm
      .split(":")
      .map(Number);
    const nowMinutes = nowHour * 60 + nowMinute;
    const scheduledMinutes = scheduledHour * 60 + scheduledMinute;
    return (
      nowMinutes >= scheduledMinutes && nowMinutes <= scheduledMinutes + 120
    );
  }

  function connectGateway(): void {
    if (stopped || !config.botToken) return;
    const socket = makeWs(DISCORD_GATEWAY);
    ws = socket;

    socket.addEventListener("message", (ev) => {
      if (typeof ev.data !== "string") return;
      let packet: {
        op?: number;
        s?: number | null;
        t?: string | null;
        d?: unknown;
      };
      try {
        packet = JSON.parse(ev.data) as typeof packet;
      } catch {
        return;
      }
      if (packet.s !== undefined && packet.s !== null) lastSeq = packet.s;

      if (packet.op === 10) {
        const hello = packet.d as { heartbeat_interval?: number } | undefined;
        const intervalMs = hello?.heartbeat_interval ?? 41250;
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        heartbeatTimer = setInterval(() => {
          try {
            socket.send(JSON.stringify({ op: 1, d: lastSeq }));
          } catch {
            log("Heartbeat send lỗi");
          }
        }, intervalMs);
        heartbeatTimer.unref?.();

        try {
          socket.send(
            JSON.stringify({
              op: 2,
              d: {
                token: config.botToken,
                intents: useMessageContentIntent
                  ? INTENTS_WITH_CONTENT
                  : INTENTS_WITHOUT_CONTENT,
                properties: {
                  os: "linux",
                  browser: "jars-server",
                  device: "jars-server",
                },
              },
            }),
          );
        } catch {
          log("Gateway identify send lỗi");
        }
        return;
      }

      if (packet.op === 0) {
        if (packet.t === "READY") {
          reconnectAttempt = 0;
          const ready = packet.d as {
            application?: { id?: string };
            user?: { username?: string };
            guilds?: { id?: string }[];
          };
          log(`Đã kết nối Gateway (${ready.user?.username ?? "bot"})`);
          const appId = ready.application?.id;
          if (appId) {
            void apiRequest(
              `/applications/${appId}/commands`,
              "PUT",
              SLASH_COMMANDS,
            );
            for (const g of ready.guilds ?? []) {
              if (g.id) {
                void apiRequest(
                  `/applications/${appId}/guilds/${g.id}/commands`,
                  "PUT",
                  SLASH_COMMANDS,
                );
              }
            }
          }
        } else if (packet.t === "MESSAGE_CREATE") {
          void handleMessageCreate(packet.d as DiscordMessageEvent).catch(
            (err) => {
              log(
                `MESSAGE_CREATE lỗi: ${err instanceof Error ? err.message : "unknown"}`,
              );
            },
          );
        } else if (packet.t === "INTERACTION_CREATE") {
          void handleInteraction(packet.d as DiscordInteraction).catch(
            (err) => {
              log(
                `INTERACTION_CREATE lỗi: ${err instanceof Error ? err.message : "unknown"}`,
              );
            },
          );
        }
      }
    });

    socket.addEventListener("close", (ev) => {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      ws = null;
      if (stopped) return;
      if (ev.code === 4014 && useMessageContentIntent) {
        useMessageContentIntent = false;
        log(
          "Bot chưa bật Message Content Intent trên Discord Developer Portal; tự chuyển sang chế độ Slash Commands + nút bấm.",
        );
      }
      const delayMs = Math.min(30_000, 2_000 * 2 ** reconnectAttempt);
      reconnectAttempt += 1;
      reconnectTimer = setTimeout(() => {
        try {
          connectGateway();
        } catch (err) {
          log(
            `Gateway reconnect lỗi: ${err instanceof Error ? err.name : "unknown"}`,
          );
        }
      }, delayMs);
      reconnectTimer.unref?.();
    });

    socket.addEventListener("error", () => {
      // close event will handle reconnect
    });
  }

  return {
    start() {
      stopped = false;
      if (config.botToken) {
        try {
          connectGateway();
        } catch (err) {
          log(
            `Gateway start lỗi: ${err instanceof Error ? err.name : "unknown"}`,
          );
        }
      }
      if (!config.channelId)
        log(
          "DISCORD_CHANNEL_ID chưa cấu hình; bot không nhận lệnh và không gửi qua bot.",
        );
      scheduleTimer = setInterval(() => {
        void checkScheduledReports().catch((err) => {
          log(
            `Lịch báo cáo lỗi: ${err instanceof Error ? err.message : "unknown"}`,
          );
        });
      }, 30_000);
      scheduleTimer.unref?.();
    },
    stop() {
      stopped = true;
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (scheduleTimer) {
        clearInterval(scheduleTimer);
        scheduleTimer = null;
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (ws) {
        try {
          ws.close(1000);
        } catch {
          // ignore
        }
        ws = null;
      }
    },
    async notifyTransactionWrite() {
      await checkBudgetAlerts();
    },
    async notifyTransactionCreated(tx: Transaction) {
      if (config.notifyWebTransactions) {
        const [cats, bal, budgets] = await Promise.all([
          service.listCategories({ includeDeleted: true }),
          service.getBalance(),
          service.listBudgets({ anchor: formatDayPrefix(tx.occurredAt) }),
        ]);
        const category = cats.find((c) => c.id === tx.categoryId);
        if (category) {
          const payload = buildTransactionConfirmPayload({
            tx,
            category,
            balance: bal.balance,
            budgets,
          });
          await sendChannelOrWebhook(payload);
        }
      }
      await checkBudgetAlerts();
    },
    async sendTestNotification() {
      const channelId = config.channelId ?? null;
      const today = currentVnDate();
      const month = monthOf(currentIso());
      const [bal, summary, loans, budgets] = await Promise.all([
        service.getBalance(),
        service.getMonthSummary(month),
        service.listLoans(),
        service.listBudgets({ anchor: today }),
      ]);
      const alertCount =
        loans.filter((l) => l.status === "overdue" || l.status === "due_soon")
          .length +
        budgets.filter((b) => b.status === "over" || b.status === "warn")
          .length;
      const ok = await sendChannelOrWebhook(
        {
          embeds: [
            {
              title: "✅ Jars · Kết nối Discord thành công",
              color: DISCORD_COLORS.inc,
              description:
                "Bot đã sẵn sàng nhận ghi nhanh 1 dòng và gửi thông báo kiểm tra.",
              fields: [
                {
                  name: "Số dư hiện tại",
                  value:
                    bal.balance === null
                      ? "Chưa chốt số dư"
                      : formatVnd(bal.balance),
                  inline: true,
                },
                {
                  name: `Thu / Chi (${month})`,
                  value: `${formatVnd(summary.income, { sign: "always" })} · ${formatVnd(-summary.expense, { sign: "always" })}`,
                  inline: true,
                },
                {
                  name: "Cảnh báo đang mở",
                  value: `${alertCount} mục`,
                  inline: true,
                },
                {
                  name: "Thử gõ nhanh 1 dòng",
                  value:
                    "`ăn sáng 35k phở bò` · `số dư` · `kiểm tra` · `/tro-giup`",
                  inline: false,
                },
              ],
            },
          ],
        },
        channelId ?? undefined,
      );
      return { ok, channelId };
    },
    checkScheduledReports,
    processTextCommand,
    processButtonInteraction,
  };
}
