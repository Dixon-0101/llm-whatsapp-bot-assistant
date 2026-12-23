import type { AlertSeverity } from "./alert_severity.js";

/** Aviso para una persona (operador), no para el cliente final. */
export class Alert {
  constructor(
    readonly severity: AlertSeverity,
    readonly text: string,
  ) {}
}
