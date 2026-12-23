import type { IncomingMessage } from "../../domain/incoming_message.js";

/** Datos del mensaje que se está atendiendo, disponibles para cada herramienta. */
export interface ToolContext {
  readonly message: IncomingMessage;
  /** Id único por operación dentro del mensaje: dos ventas en un mismo mensaje no se pisan. */
  nextOperationId(): string;
}
