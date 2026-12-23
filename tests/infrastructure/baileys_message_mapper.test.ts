import type { WAMessage } from "baileys";
import { describe, expect, it } from "vitest";
import { InvalidMessageText } from "../../src/domain/invalid_message_text.js";
import { BaileysMessageMapper } from "../../src/infrastructure/whatsapp/baileys_message_mapper.js";
import { TEST_CHAT, TEST_DATE } from "../support/make_incoming_message.js";

const TIMESTAMP_S = 1_790_000_000;
const mapper = new BaileysMessageMapper(() => TEST_DATE);

function rawMessage(overrides: Partial<WAMessage> = {}): WAMessage {
  return {
    key: { id: "ABC", remoteJid: TEST_CHAT, fromMe: false },
    message: { conversation: "hola" },
    messageTimestamp: TIMESTAMP_S,
    ...overrides,
  };
}

describe("BaileysMessageMapper", () => {
  it("maps a plain text message", () => {
    const message = mapper.toIncomingMessage(rawMessage());

    expect(message?.id).toBe("ABC");
    expect(message?.chatId.value).toBe(TEST_CHAT);
    expect(message?.text.value).toBe("hola");
    expect(message?.receivedAt).toEqual(new Date(TIMESTAMP_S * 1000));
  });

  it("takes the sender phone from a phone jid", () => {
    expect(mapper.toIncomingMessage(rawMessage())?.senderPhone?.digits).toBe("584121234567");
  });

  it("takes the sender phone from remoteJidAlt when the chat is a lid", () => {
    const raw = rawMessage({
      key: { id: "A", remoteJid: "123456789012345@lid", remoteJidAlt: "584249998877@s.whatsapp.net", fromMe: false },
    });
    expect(mapper.toIncomingMessage(raw)?.senderPhone?.digits).toBe("584249998877");
  });

  it("leaves the sender phone empty when only a lid is known", () => {
    const raw = rawMessage({ key: { id: "A", remoteJid: "123456789012345@lid", fromMe: false } });
    expect(mapper.toIncomingMessage(raw)?.senderPhone).toBeNull();
  });

  it("detects a reply quoting another message and keeps the quoted text", () => {
    const raw = rawMessage({
      message: {
        extendedTextMessage: {
          text: "¿y esto de qué es?",
          contextInfo: { stanzaId: "OLD-1", quotedMessage: { conversation: "🧾 Tu saldo: $ 8,00" } },
        },
      },
    });

    const message = mapper.toIncomingMessage(raw);

    expect(message?.isReply).toBe(true);
    expect(message?.quotedText).toBe("🧾 Tu saldo: $ 8,00");
  });

  it("marks plain messages as not replies", () => {
    const message = mapper.toIncomingMessage(rawMessage());
    expect(message?.isReply).toBe(false);
    expect(message?.quotedText).toBeNull();
  });

  it("maps extended text messages", () => {
    const raw = rawMessage({ message: { extendedTextMessage: { text: "con enlace" } } });
    expect(mapper.toIncomingMessage(raw)?.text.value).toBe("con enlace");
  });

  it("unwraps ephemeral messages", () => {
    const raw = rawMessage({ message: { ephemeralMessage: { message: { conversation: "temporal" } } } });
    expect(mapper.toIncomingMessage(raw)?.text.value).toBe("temporal");
  });

  it("uses the clock when the message has no timestamp", () => {
    const raw = rawMessage({ messageTimestamp: undefined });
    expect(mapper.toIncomingMessage(raw)?.receivedAt).toEqual(TEST_DATE);
  });

  it.each([
    ["own messages", { key: { id: "A", remoteJid: TEST_CHAT, fromMe: true } }],
    ["group messages", { key: { id: "A", remoteJid: "123-456@g.us", fromMe: false } }],
    ["status broadcasts", { key: { id: "A", remoteJid: "status@broadcast", fromMe: false } }],
    ["newsletters", { key: { id: "A", remoteJid: "123@newsletter", fromMe: false } }],
    ["messages without text", { message: { imageMessage: {} } }],
    ["blank messages", { message: { conversation: "   " } }],
  ])("ignores %s", (_case, overrides) => {
    expect(mapper.toIncomingMessage(rawMessage(overrides as Partial<WAMessage>))).toBeNull();
  });

  it("rejects text over the maximum length", () => {
    const raw = rawMessage({ message: { conversation: "a".repeat(70_000) } });
    expect(() => mapper.toIncomingMessage(raw)).toThrow(InvalidMessageText);
  });
});
