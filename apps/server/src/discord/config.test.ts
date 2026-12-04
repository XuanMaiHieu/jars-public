import { describe, expect, it } from "vitest";
import { isDiscordEnabled, loadDiscordConfig } from "./config";

describe("loadDiscordConfig", () => {
  it("dùng giá trị mặc định khi chưa cấu hình biến môi trường", () => {
    const cfg = loadDiscordConfig({});
    expect(cfg).toEqual({
      botToken: undefined,
      channelId: undefined,
      allowedUserIds: [],
      webhookUrl: undefined,
      morningReportTime: "08:00",
      dailySummaryTime: "21:30",
      notifyWebTransactions: true,
    });
    expect(isDiscordEnabled(cfg)).toBe(false);
  });

  it("đọc DISCORD_TOKEN / DISCORD_BOT_TOKEN, channel, allowedUserIds, webhook và cờ notify", () => {
    const withAlias = loadDiscordConfig({ DISCORD_TOKEN: " tok-alias " });
    expect(withAlias.botToken).toBe("tok-alias");
    expect(isDiscordEnabled(withAlias)).toBe(true);

    const cfg = loadDiscordConfig({
      DISCORD_BOT_TOKEN: " bot-tok ",
      DISCORD_CHANNEL_ID: " 123456 ",
      DISCORD_ALLOWED_USER_IDS: " u1, , u2 ",
      DISCORD_WEBHOOK_URL: " https://discord.com/api/webhooks/1/a ",
      DISCORD_MORNING_REPORT_TIME: "07:30",
      DISCORD_DAILY_SUMMARY_TIME: "off",
      DISCORD_NOTIFY_WEB_TX: "off",
    });
    expect(cfg).toEqual({
      botToken: "bot-tok",
      channelId: "123456",
      allowedUserIds: ["u1", "u2"],
      webhookUrl: "https://discord.com/api/webhooks/1/a",
      morningReportTime: "07:30",
      dailySummaryTime: null,
      notifyWebTransactions: false,
    });
    expect(isDiscordEnabled(cfg)).toBe(true);
  });

  it("từ chối định dạng giờ báo cáo không hợp lệ", () => {
    expect(() =>
      loadDiscordConfig({ DISCORD_MORNING_REPORT_TIME: "25:00" }),
    ).toThrow(/DISCORD_MORNING_REPORT_TIME/);
    expect(() =>
      loadDiscordConfig({ DISCORD_DAILY_SUMMARY_TIME: "9:30" }),
    ).toThrow(/DISCORD_DAILY_SUMMARY_TIME/);
  });
});
