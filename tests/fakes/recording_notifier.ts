import type { Alert } from "../../src/application/alerts/alert.js";
import type { Notifier } from "../../src/application/ports/notifier.js";

/** Notifier falso que guarda las alertas. */
export class RecordingNotifier implements Notifier {
  readonly alerts: Alert[] = [];

  async notify(alert: Alert): Promise<void> {
    this.alerts.push(alert);
  }
}
