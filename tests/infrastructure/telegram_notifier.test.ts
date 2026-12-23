import { describe, expect, it, vi } from "vitest";
import { Alert } from "../../src/application/alerts/alert.js";
import { AlertSeverity } from "../../src/application/alerts/alert_severity.js";
import { NotificationFailed } from "../../src/application/errors/notification_failed.js";
import { TelegramNotifier } from "../../src/infrastructure/notifications/telegram_notifier.js";

const SETTINGS = { botToken: "TEST-TOKEN-123", chatId: "42" };
const ALERT = new Alert(AlertSeverity.CRITICAL, "sesión cerrada");

describe("TelegramNotifier", () => {
  it("posts the alert text to the configured chat", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 200 }));

    await new TelegramNotifier(SETTINGS, fetchFn).notify(ALERT);

    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.telegram.org/botTEST-TOKEN-123/sendMessage");
    expect(JSON.parse(init.body as string)).toEqual({ chat_id: "42", text: "sesión cerrada" });
  });

  it("fails when Telegram rejects the request", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 401 }));
    await expect(new TelegramNotifier(SETTINGS, fetchFn).notify(ALERT)).rejects.toThrow(NotificationFailed);
  });

  it("never exposes the token when the request fails", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("fetch failed for https://api.telegram.org/botTEST-TOKEN-123/sendMessage");
    });

    const error = await new TelegramNotifier(SETTINGS, fetchFn).notify(ALERT).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(NotificationFailed);
    expect(String((error as Error).message)).not.toContain("TEST-TOKEN-123");
  });
});
