import type { IncomingMessage } from "../../domain/incoming_message.js";

/** Lo que recibe un comando: las palabras después del nombre y el mensaje original. */
export interface CommandInput {
  readonly args: readonly string[];
  readonly message: IncomingMessage;
  // Identifica la operación para no registrarla dos veces. Con comandos de texto es el id del mensaje;
  // con la asistente, uno por herramienta ejecutada (un mensaje puede traer varias ventas).
  readonly operationId: string;
}
