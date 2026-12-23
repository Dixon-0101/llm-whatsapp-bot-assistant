import { describeError } from "../application/errors/describe_error.js";
import type { Logger } from "../application/ports/logger.js";
import type { ReminderDispatcher } from "../application/reminders/reminder_dispatcher.js";

/** Revisa cada pocos segundos si hay avisos programados por enviar. Un intento fallido se repite en la próxima. */
export class ReminderWorker {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(
    private readonly dispatcher: ReminderDispatcher,
    private readonly everySeconds: number,
    private readonly logger: Logger,
  ) {}

  start(): void {
    this.timer = setInterval(() => void this.check(), this.everySeconds * 1000);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  async check(): Promise<void> {
    // Si una revisión tarda (p. ej. la tasa BCV), no se monta otra encima: no se envía un aviso dos veces.
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      const sent = await this.dispatcher.sendDue();
      if (sent > 0) {
        this.logger.info("Reminders sent", { sent });
      }
    } catch (error) {
      this.logger.error("Reminder check failed", { error: describeError(error) });
    } finally {
      this.running = false;
    }
  }
}
