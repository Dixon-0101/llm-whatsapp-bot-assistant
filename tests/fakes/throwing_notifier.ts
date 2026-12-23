import { NotificationFailed } from "../../src/application/errors/notification_failed.js";
import type { Notifier } from "../../src/application/ports/notifier.js";

/** Notifier falso que siempre falla. */
export class ThrowingNotifier implements Notifier {
  async notify(): Promise<void> {
    throw new NotificationFailed("unreachable");
  }
}
