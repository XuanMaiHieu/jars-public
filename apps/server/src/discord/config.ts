export interface DiscordConfig {
  botToken: string | undefined;
  channelId: string | undefined;
  allowedUserIds: string[];
  webhookUrl: string | undefined;
  /** Giờ VN dạng `HH:mm` (mặc định `"08:00"`), `null` khi đặt `"off"`. */
  morningReportTime: string | null;
  /** Giờ VN dạng `HH:mm` (mặc định `"21:30"`), `null` khi đặt `"off"`. */
  dailySummaryTime: string | null;
  /** Tự động gửi thẻ xác nhận lên Discord khi lưu giao dịch mới từ Web (mặc định `true`). */
  notifyWebTransactions: boolean;
}

type Env = Record<string, string | undefined>;

const TIME_HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

function nonEmpty(v: string | undefined): string | undefined {
  const t = v?.trim();
  return t ? t : undefined;
}

function parseBoolDefaultTrue(raw: string | undefined): boolean {
  const v = nonEmpty(raw)?.toLowerCase();
  if (v === undefined) return true;
  return v !== "false" && v !== "0" && v !== "off";
}

function parseScheduleTime(
  raw: string | undefined,
  fallback: string,
  envName: string,
): string | null {
  const v = nonEmpty(raw);
  if (v === undefined) return fallback;
  if (v.toLowerCase() === "off") return null;
  if (!TIME_HH_MM.test(v)) {
    throw new Error(`${envName} không hợp lệ (dùng HH:mm hoặc off): "${v}"`);
  }
  return v;
}

/** Đọc cấu hình Discord Bot & thông báo từ biến môi trường. */
export function loadDiscordConfig(env: Env): DiscordConfig {
  const allowedRaw = nonEmpty(env.DISCORD_ALLOWED_USER_IDS) ?? "";
  return {
    botToken: nonEmpty(env.DISCORD_BOT_TOKEN) ?? nonEmpty(env.DISCORD_TOKEN),
    channelId: nonEmpty(env.DISCORD_CHANNEL_ID),
    allowedUserIds: allowedRaw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s !== ""),
    webhookUrl: nonEmpty(env.DISCORD_WEBHOOK_URL),
    morningReportTime: parseScheduleTime(
      env.DISCORD_MORNING_REPORT_TIME,
      "08:00",
      "DISCORD_MORNING_REPORT_TIME",
    ),
    dailySummaryTime: parseScheduleTime(
      env.DISCORD_DAILY_SUMMARY_TIME,
      "21:30",
      "DISCORD_DAILY_SUMMARY_TIME",
    ),
    notifyWebTransactions: parseBoolDefaultTrue(env.DISCORD_NOTIFY_WEB_TX),
  };
}

/** Có ít nhất botToken hoặc webhookUrl thì dịch vụ Discord mới kích hoạt. */
export function isDiscordEnabled(config: DiscordConfig): boolean {
  return config.botToken !== undefined || config.webhookUrl !== undefined;
}
