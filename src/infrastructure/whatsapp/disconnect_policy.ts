import { DisconnectReason } from "baileys";
import { ConnectionLossKind } from "../../application/events/connection_loss_kind.js";

// Cortes que reconectar no arregla; cualquier otro código se trata como temporal.
// `badSession` (500) NO está: Baileys usa 500 como valor por defecto en `stream:error` (p. ej. cuando llega
// un ack de estado de media), y detener el bot ahí era un falso «sesión cerrada» con la sesión intacta.
const PERMANENT_LOSSES: ReadonlyMap<number, ConnectionLossKind> = new Map([
  [DisconnectReason.loggedOut, ConnectionLossKind.LOGGED_OUT],
  [DisconnectReason.multideviceMismatch, ConnectionLossKind.LOGGED_OUT],
  [DisconnectReason.forbidden, ConnectionLossKind.BANNED],
  // Reconectar aquí pelearía la sesión con la otra conexión, en bucle.
  [DisconnectReason.connectionReplaced, ConnectionLossKind.REPLACED],
]);

/** Decide, según el código de cierre de Baileys, si el corte es definitivo. */
export class DisconnectPolicy {
  /** Devuelve el tipo de pérdida definitiva, o `null` si conviene reconectar. */
  permanentLossFor(statusCode: number | undefined): ConnectionLossKind | null {
    return statusCode === undefined ? null : (PERMANENT_LOSSES.get(statusCode) ?? null);
  }
}
