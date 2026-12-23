import { ChatId } from "../../src/domain/chat_id.js";
import { IncomingMessage } from "../../src/domain/incoming_message.js";
import { MessageText } from "../../src/domain/message_text.js";
import { PhoneNumber } from "../../src/domain/phone_number.js";

export const TEST_CHAT = "584121234567@s.whatsapp.net";
export const TEST_DATE = new Date("2026-11-21T12:00:00Z");

/** Crea un mensaje entrante válido para pruebas. */
export function makeIncomingMessage(text = "hola", id = "MSG-1", phoneDigits = "584121234567"): IncomingMessage {
  return new IncomingMessage({
    id,
    chatId: ChatId.from(`${phoneDigits}@s.whatsapp.net`),
    text: MessageText.from(text),
    receivedAt: TEST_DATE,
    senderPhone: PhoneNumber.fromInternational(phoneDigits),
  });
}
