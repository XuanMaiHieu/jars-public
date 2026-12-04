import { LocalDataService } from "@jars/core";
import { describe, expect, it } from "vitest";
import { openDatabase } from "../db";
import { createDiscordBot } from "./bot";
import { loadDiscordConfig } from "./config";

function setupEnv(nowIsoStr = "2026-11-28T08:05:00.000Z") {
  const database = openDatabase(":memory:");
  const service = new LocalDataService(database.db, { origin: "web" });
  const sent: { url: string; body: unknown }[] = [];

  const fetchImpl: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();
    const body =
      typeof init?.body === "string"
        ? (JSON.parse(init.body) as unknown)
        : null;
    sent.push({ url, body });
    return new Response(JSON.stringify({ id: "msg-1" }), { status: 200 });
  };

  return {
    database,
    service,
    sent,
    fetchImpl,
    now: () => new Date(nowIsoStr),
  };
}

describe("DiscordBot", () => {
  it("nhập 1 dòng ghi giao dịch vào DB, kích hoạt onWrite, và hỗ trợ Hoàn tác", async () => {
    const { database, service, sent, fetchImpl, now } = setupEnv();
    try {
      const cat = await service.createCategory({
        name: "Ăn sáng",
        type: "expense",
        icon: null,
        color: null,
      });
      await service.createBudget({
        name: "Ăn uống",
        period: "month",
        scope: "include",
        categoryIds: [cat.id],
        startDate: "2026-11-01",
        amount: 100_000,
        alertPct: 80,
      });

      let writes = 0;
      const bot = createDiscordBot({
        config: loadDiscordConfig({
          DISCORD_BOT_TOKEN: "tok",
          DISCORD_CHANNEL_ID: "chan-1",
          DISCORD_ALLOWED_USER_IDS: "user-1",
        }),
        db: database.db,
        service,
        onWrite: () => {
          writes += 1;
        },
        fetchImpl,
        now,
      });

      const res = await bot.processTextCommand("ăn sáng 85k phở bò", "user-1");
      expect(res?.embeds?.[0]?.title).toContain("−85.000");
      expect(writes).toBe(1);
      // Cảnh báo vượt ngưỡng 80% được gửi qua kênh
      expect(
        sent.some((s) =>
          JSON.stringify(s.body).includes("Sắp chạm hạn mức: Ăn uống"),
        ),
      ).toBe(true);

      const list = await service.listTransactions({ month: "2026-11" });
      expect(list).toHaveLength(1);
      expect(list[0]?.amount).toBe(85_000);

      // Bấm nút Hoàn tác
      const customId = res?.components?.[0]?.components[0]?.custom_id ?? "";
      expect(customId).toBe(`undo_tx:${list[0]?.id}`);
      const undone = await bot.processButtonInteraction(customId);
      expect(undone.embeds?.[0]?.title).toContain("hoàn tác");
      expect(await service.listTransactions({ month: "2026-11" })).toHaveLength(
        0,
      );
    } finally {
      database.close();
    }
  });

  it("gửi noti nhắc đầu ngày và tổng kết cuối ngày đúng 1 lần mỗi ngày", async () => {
    // 2026-11-28 21:35 giờ VN = 14:35 UTC
    const { database, service, sent, fetchImpl, now } = setupEnv(
      "2026-11-28T14:35:00.000Z",
    );
    try {
      const cat = await service.createCategory({
        name: "Cafe",
        type: "expense",
        icon: null,
        color: null,
      });
      await service.createTransaction({
        categoryId: cat.id,
        amount: 45_000,
        occurredAt: "2026-11-28T10:00:00+07:00",
        note: "Espresso",
      });
      await service.createLoan({
        direction: "lend",
        person: "Người mượn A",
        amount: 500_000,
        occurredAt: "2026-11-20T09:00:00+07:00",
        dueDate: "2026-11-27",
      });

      const bot = createDiscordBot({
        config: loadDiscordConfig({
          DISCORD_WEBHOOK_URL: "https://discord.com/api/webhooks/1/x",
          DISCORD_MORNING_REPORT_TIME: "08:00",
          DISCORD_DAILY_SUMMARY_TIME: "21:30",
        }),
        db: database.db,
        service,
        fetchImpl,
        now,
      });

      await bot.checkScheduledReports();
      expect(sent).toHaveLength(1);
      expect(JSON.stringify(sent[0]?.body)).toContain(
        "Tổng kết ngày 28/11/2026",
      );

      // Chạy lại trong cùng ngày -> không gửi trùng
      await bot.checkScheduledReports();
      expect(sent).toHaveLength(1);
    } finally {
      database.close();
    }
  });

  it("không tự dò kênh; webhook vẫn gửi khi thiếu channelId", async () => {
    const database = openDatabase(":memory:");
    const service = new LocalDataService(database.db, { origin: "web" });
    const sent: { url: string; body: unknown }[] = [];

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const body =
        typeof init?.body === "string"
          ? (JSON.parse(init.body) as unknown)
          : null;
      sent.push({ url, body });
      return new Response(JSON.stringify({ id: "msg-1" }), { status: 200 });
    };

    try {
      const cat = await service.createCategory({
        name: "Đồ uống",
        type: "expense",
        icon: null,
        color: null,
      });
      const bot = createDiscordBot({
        config: loadDiscordConfig({
          DISCORD_WEBHOOK_URL: "https://discord.com/api/webhooks/1/x",
        }),
        db: database.db,
        service,
        fetchImpl,
        now: () => new Date("2026-11-28T03:00:00.000Z"),
      });

      const testRes = await bot.sendTestNotification();
      expect(testRes).toEqual({ ok: true, channelId: null });
      expect(sent[0]?.url).toContain("/webhooks/1/x");
      expect(JSON.stringify(sent[0]?.body)).toContain(
        "Kết nối Discord thành công",
      );

      const tx = await service.createTransaction({
        categoryId: cat.id,
        amount: 28_000,
        occurredAt: "2026-11-28T10:00:00+07:00",
        note: "Monster",
      });
      await bot.notifyTransactionCreated(tx);
      expect(sent).toHaveLength(2);
      expect(JSON.stringify(sent[1]?.body)).toContain("−28.000");
    } finally {
      database.close();
    }
  });

  it("không gửi lịch khi webhook lỗi, thử lại trong cửa sổ 2 giờ, bỏ qua lịch quá hạn", async () => {
    const { database, service } = setupEnv("2026-11-28T01:00:00.000Z"); // 08:00 VN
    try {
      await service.createLoan({
        direction: "lend",
        person: "Người mượn",
        amount: 50_000,
        occurredAt: "2026-11-20T09:00:00+07:00",
        dueDate: "2026-11-27",
      });
      let attempts = 0;
      const bot = createDiscordBot({
        config: loadDiscordConfig({
          DISCORD_WEBHOOK_URL: "https://discord.com/api/webhooks/1/secret",
          DISCORD_DAILY_SUMMARY_TIME: "off",
        }),
        db: database.db,
        service,
        fetchImpl: async () => {
          attempts += 1;
          return attempts === 1
            ? new Response("failed", { status: 500 })
            : new Response(null, { status: 200 });
        },
        now: () => new Date("2026-11-28T01:00:00.000Z"),
      });
      await bot.checkScheduledReports();
      await bot.checkScheduledReports();
      expect(attempts).toBe(2);
      await bot.checkScheduledReports();
      expect(attempts).toBe(2);
    } finally {
      database.close();
    }

    const late = setupEnv("2026-11-28T03:00:00.001Z"); // sau 2 giờ
    try {
      let attempts = 0;
      const bot = createDiscordBot({
        config: loadDiscordConfig({
          DISCORD_WEBHOOK_URL: "https://discord.com/api/webhooks/1/secret",
          DISCORD_DAILY_SUMMARY_TIME: "off",
        }),
        db: late.database.db,
        service: late.service,
        fetchImpl: async () => {
          attempts += 1;
          return new Response(null, { status: 200 });
        },
        now: () => new Date("2026-11-28T03:00:00.001Z"),
      });
      await bot.checkScheduledReports();
      expect(attempts).toBe(0);
    } finally {
      late.database.close();
    }
  });

  it("connectGateway ném lỗi được bắt trong start và lệnh bị từ chối khi whitelist rỗng", async () => {
    const { database, service } = setupEnv();
    try {
      const bot = createDiscordBot({
        config: loadDiscordConfig({
          DISCORD_TOKEN: "tok",
          DISCORD_CHANNEL_ID: "chan",
        }),
        db: database.db,
        service,
        wsFactory: () => {
          throw new Error("secret-token");
        },
        log: () => {},
      });
      expect(() => bot.start()).not.toThrow();
      expect(await bot.processTextCommand("?", "user-1")).toBeNull();
      bot.stop();
    } finally {
      database.close();
    }
  });

  it("từ chối user ngoài whitelist, sai kênh, nút sai kênh và DM bằng ephemeral", async () => {
    const { database, service } = setupEnv();
    try {
      let onMessage: ((ev: { data?: unknown }) => void) | undefined;
      const calls: { url: string; body: unknown }[] = [];
      const logs: string[] = [];
      const bot = createDiscordBot({
        config: loadDiscordConfig({
          DISCORD_TOKEN: "tok",
          DISCORD_CHANNEL_ID: "allowed-channel",
          DISCORD_ALLOWED_USER_IDS: "allowed-user",
        }),
        db: database.db,
        service,
        wsFactory: () => ({
          send: () => {},
          close: () => {},
          addEventListener: (type, listener) => {
            if (type === "message") onMessage = listener;
          },
        }),
        fetchImpl: async (input, init) => {
          const url = typeof input === "string" ? input : input.toString();
          const body =
            typeof init?.body === "string"
              ? (JSON.parse(init.body) as unknown)
              : null;
          calls.push({ url, body });
          return new Response(null, { status: 500 });
        },
        log: (message) => logs.push(message),
      });
      bot.start();
      const dispatch = (
        id: string,
        user: string,
        channel: string,
        guild = "guild",
        type = 2,
      ) => {
        onMessage?.({
          data: JSON.stringify({
            op: 0,
            t: "INTERACTION_CREATE",
            d: {
              id,
              token: `secret-${id}`,
              type,
              guild_id: guild || undefined,
              channel_id: channel,
              member: { user: { id: user } },
              data:
                type === 3 ? { custom_id: "undo_tx:tx" } : { name: "tro-giup" },
            },
          }),
        });
      };
      dispatch("outside", "stranger", "allowed-channel");
      dispatch("wrong-slash", "allowed-user", "other-channel");
      dispatch("wrong-button", "allowed-user", "other-channel", "guild", 3);
      dispatch("dm", "allowed-user", "allowed-channel", "");
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(calls).toHaveLength(4);
      expect(
        calls.every((call) => JSON.stringify(call.body).includes('"flags":64')),
      ).toBe(true);
      expect(logs.join(" ")).not.toContain("secret-");
      expect(logs.join(" ")).toContain("[redacted]");
      bot.stop();
    } finally {
      database.close();
    }
  });

  it("bỏ qua tin nhắn sai kênh và không gửi bằng bot khi thiếu channelId", async () => {
    const { database, service } = setupEnv();
    try {
      let onMessage: ((ev: { data?: unknown }) => void) | undefined;
      const sent: string[] = [];
      const bot = createDiscordBot({
        config: loadDiscordConfig({
          DISCORD_TOKEN: "tok",
          DISCORD_ALLOWED_USER_IDS: "user-1",
        }),
        db: database.db,
        service,
        wsFactory: () => ({
          send: () => {},
          close: () => {},
          addEventListener: (type, listener) => {
            if (type === "message") onMessage = listener;
          },
        }),
        fetchImpl: async (input) => {
          sent.push(typeof input === "string" ? input : input.toString());
          return new Response(null, { status: 204 });
        },
        now: () => new Date("2026-11-28T03:00:00.000Z"),
      });
      bot.start();
      onMessage?.({
        data: JSON.stringify({
          op: 0,
          t: "MESSAGE_CREATE",
          d: {
            id: "m1",
            channel_id: "other",
            content: "?",
            author: { id: "user-1" },
          },
        }),
      });
      const result = await bot.sendTestNotification();
      expect(result).toEqual({ ok: false, channelId: null });
      expect(sent).toHaveLength(0);
      bot.stop();
    } finally {
      database.close();
    }
  });
});
