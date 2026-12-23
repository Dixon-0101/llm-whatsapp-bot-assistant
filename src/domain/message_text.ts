import { InvalidMessageText } from "./invalid_message_text.js";

// Límite de seguridad: WhatsApp acepta textos largos, pero nada razonable pasa de esto.
const MAX_LENGTH = 65_536;

/** Texto de un mensaje: sin espacios sobrantes en los extremos y nunca vacío. */
export class MessageText {
  private constructor(readonly value: string) {}

  static from(raw: string): MessageText {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      throw new InvalidMessageText("empty");
    }
    if (trimmed.length > MAX_LENGTH) {
      throw new InvalidMessageText("too long");
    }
    return new MessageText(trimmed);
  }
}
