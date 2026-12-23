import type { PhoneNumber } from "../../domain/phone_number.js";

/**
 * Número de WhatsApp con el que el bot está conectado ahora (su "línea").
 * Lanza `MessageNotSent` si no hay conexión: sin línea no se puede enviar nada.
 */
export interface LineIdentity {
  current(): PhoneNumber;
}
