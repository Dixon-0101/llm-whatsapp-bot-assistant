import { InvalidChatId } from "./invalid_chat_id.js";
import { InvalidPhoneNumber } from "./invalid_phone_number.js";
import { PhoneNumber } from "./phone_number.js";

const JID_PATTERN = /^[^@\s]+@[a-z.]+$/;
const VISIBLE_SUFFIX_LENGTH = 4;
const MASK = "***";
const PHONE_SERVER = "s.whatsapp.net";

/**
 * Identificador de un chat de WhatsApp (JID).
 * Puede ser un número (`@s.whatsapp.net`) o un LID (`@lid`): desde Baileys 7 no siempre
 * llega el teléfono, por eso no se modela como `PhoneNumber`.
 */
export class ChatId {
  private constructor(readonly value: string) {}

  static from(raw: string): ChatId {
    if (!JID_PATTERN.test(raw)) {
      throw new InvalidChatId();
    }
    return new ChatId(raw);
  }

  equals(other: ChatId): boolean {
    return this.value === other.value;
  }

  /** Teléfono del chat si es un chat de número (`@s.whatsapp.net`); null si es un LID u otro tipo. */
  toPhone(): PhoneNumber | null {
    const [user, server] = this.value.split("@");
    if (server !== PHONE_SERVER) {
      return null;
    }
    try {
      return PhoneNumber.fromInternational(user.split(":")[0]);
    } catch (error) {
      if (error instanceof InvalidPhoneNumber) {
        return null;
      }
      throw error;
    }
  }

  /** Versión apta para logs: no expone el identificador completo. */
  masked(): string {
    const [user, server] = this.value.split("@");
    return `${MASK}${user.slice(-VISIBLE_SUFFIX_LENGTH)}@${server}`;
  }
}
