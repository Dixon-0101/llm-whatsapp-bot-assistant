import { Alert } from "../application/alerts/alert.js";
import { AlertSeverity } from "../application/alerts/alert_severity.js";
import { ConnectionLossKind } from "../application/events/connection_loss_kind.js";

const BUSINESS_PLACEHOLDER = "{business}";

// Textos para la persona que opera el bot (Telegram). `{business}` identifica al comercio.
const TEMPLATES: Readonly<Record<ConnectionLossKind, { severity: AlertSeverity; text: string }>> = {
  [ConnectionLossKind.LOGGED_OUT]: {
    severity: AlertSeverity.CRITICAL,
    text: "🔴 [{business}] La sesión de WhatsApp se cerró. Hay que volver a escanear el QR (./reset-session.sh).",
  },
  [ConnectionLossKind.BANNED]: {
    severity: AlertSeverity.CRITICAL,
    text: "🚨 [{business}] WhatsApp rechazó el número (posible baneo). El bot quedó detenido y no reintentará.",
  },
  [ConnectionLossKind.REPLACED]: {
    severity: AlertSeverity.CRITICAL,
    text: "🟠 [{business}] Otra conexión abrió esta misma sesión y desplazó al bot. Revisa que no haya dos bots con la misma sesión.",
  },
  [ConnectionLossKind.RECONNECT_EXHAUSTED]: {
    severity: AlertSeverity.WARNING,
    text: "🟠 [{business}] No se pudo reconectar a WhatsApp tras varios intentos. El contenedor se reiniciará solo.",
  },
};

/** Alertas de conexión con el nombre del comercio ya puesto. */
export function buildConnectionAlerts(businessName: string): Record<ConnectionLossKind, Alert> {
  const entries = Object.entries(TEMPLATES).map(([kind, template]) => [
    kind,
    new Alert(template.severity, template.text.replace(BUSINESS_PLACEHOLDER, businessName)),
  ]);
  return Object.fromEntries(entries) as Record<ConnectionLossKind, Alert>;
}
