import type { Alert } from "../../application/alerts/alert.js";
import { NotificationFailed } from "../../application/errors/notification_failed.js";
import type { Notifier } from "../../application/ports/notifier.js";

const TELEGRAM_API_URL = "https://api.telegram.org";
const REQUEST_TIMEOUT_MS = 10_000;

export interface TelegramSettings {
  readonly botToken: string;
  readonly chatId: string;
}

/** Envía las alertas a un chat de Telegram con la Bot API. */
export class TelegramNotifier implements Notifier {
  constructor(
    private readonly settings: TelegramSettings,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async notify(alert: Alert): Promise<void> {
    const response = await this.post(alert.text);
    if (!response.ok) {
      throw new NotificationFailed(`Telegram responded with status ${response.status}`);
    }
  }

  // El token va en la URL: los errores de red se reemplazan para que nunca lleguen a los logs.
  private async post(text: string): Promise<Response> {
    try {
      return await this.fetchFn(`${TELEGRAM_API_URL}/bot${this.settings.botToken}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: this.settings.chatId, text }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      const kind = error instanceof Error ? error.name : "UnknownError";
      throw new NotificationFailed(`Telegram request failed (${kind})`);
    }
  }
}
