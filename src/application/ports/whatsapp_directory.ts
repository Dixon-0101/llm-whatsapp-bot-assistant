import type { PhoneNumber } from "../../domain/phone_number.js";

/** Consulta si un teléfono tiene cuenta de WhatsApp. */
export interface WhatsAppDirectory {
  hasWhatsApp(phone: PhoneNumber): Promise<boolean>;
}
