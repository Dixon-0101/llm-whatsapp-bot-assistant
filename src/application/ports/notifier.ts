import type { Alert } from "../alerts/alert.js";

/** Avisa a una persona por un canal externo (hoy Telegram). */
export interface Notifier {
  notify(alert: Alert): Promise<void>;
}
