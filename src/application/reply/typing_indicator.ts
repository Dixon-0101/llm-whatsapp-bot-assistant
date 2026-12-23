import type { ChatId } from "../../domain/chat_id.js";
import { describeError } from "../errors/describe_error.js";
import type { ChatActivity } from "../ports/chat_activity.js";
import type { Logger } from "../ports/logger.js";

// WhatsApp apaga el «escribiendo…» a los ~25 s: se renueva antes, mientras el modelo sigue pensando.
const DEFAULT_REFRESH_MS = 10_000;

/**
 * Muestra «escribiendo…» mientras se prepara y envía una respuesta, como lo haría una persona.
 * Los fallos se registran y se ignoran a propósito: son solo una señal visual.
 */
export class TypingIndicator {
  constructor(
    private readonly activity: ChatActivity,
    private readonly logger: Logger,
    private readonly refreshMs: number = DEFAULT_REFRESH_MS,
  ) {}

  async around<T>(chatId: ChatId, work: () => Promise<T>): Promise<T> {
    await this.quietly("show typing", () => this.activity.showTyping(chatId));
    const refresh = setInterval(() => void this.quietly("refresh typing", () => this.activity.showTyping(chatId)),
      this.refreshMs);
    try {
      return await work();
    } finally {
      clearInterval(refresh);
      await this.quietly("stop typing", () => this.activity.stopTyping(chatId));
    }
  }

  async quietly(action: string, call: () => Promise<void>): Promise<void> {
    try {
      await call();
    } catch (error) {
      this.logger.debug("Chat activity signal failed", { action, error: describeError(error) });
    }
  }
}
