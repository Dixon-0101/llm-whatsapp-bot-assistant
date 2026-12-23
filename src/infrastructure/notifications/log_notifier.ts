import type { Alert } from "../../application/alerts/alert.js";
import type { Logger } from "../../application/ports/logger.js";
import type { Notifier } from "../../application/ports/notifier.js";

/** Respaldo cuando Telegram no está configurado: la alerta solo queda en los logs. */
export class LogNotifier implements Notifier {
  constructor(private readonly logger: Logger) {}

  async notify(alert: Alert): Promise<void> {
    this.logger.error("Alert (Telegram not configured)", { severity: alert.severity, text: alert.text });
  }
}
