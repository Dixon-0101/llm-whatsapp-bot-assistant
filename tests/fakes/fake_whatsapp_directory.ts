import type { WhatsAppDirectory } from "../../src/application/ports/whatsapp_directory.js";
import type { PhoneNumber } from "../../src/domain/phone_number.js";

/** Directorio falso: todos tienen WhatsApp salvo los números indicados. */
export class FakeWhatsAppDirectory implements WhatsAppDirectory {
  constructor(private readonly withoutWhatsApp: readonly string[] = []) {}

  async hasWhatsApp(phone: PhoneNumber): Promise<boolean> {
    return !this.withoutWhatsApp.includes(phone.digits);
  }
}
