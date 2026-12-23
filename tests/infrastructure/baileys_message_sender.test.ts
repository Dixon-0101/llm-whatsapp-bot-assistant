import type { WASocket } from "baileys";
import { describe, expect, it, vi } from "vitest";
import { ChatId } from "../../src/domain/chat_id.js";
import { MediaKind } from "../../src/domain/media_attachment.js";
import { MessageText } from "../../src/domain/message_text.js";
import { OutgoingMessage } from "../../src/domain/outgoing_message.js";
import { BaileysMessageRefCodec } from "../../src/infrastructure/whatsapp/baileys_message_ref_codec.js";
import { BaileysMessageSender } from "../../src/infrastructure/whatsapp/baileys_message_sender.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";

function setUp() {
  const sendMessage = vi.fn(async () => ({ key: { remoteJid: "584241112233@s.whatsapp.net", id: "SENT-1", fromMe: true } }));
  const socket = { sendMessage } as unknown as WASocket;
  const sender = new BaileysMessageSender({ getOpenSocket: () => socket }, new BaileysMessageRefCodec());
  return { sender, sendMessage };
}
const CHAT = ChatId.from("584241112233@s.whatsapp.net");

describe("BaileysMessageSender", () => {
  it("sends a plain text message", async () => {
    const { sender, sendMessage } = setUp();

    await sender.send(new OutgoingMessage(CHAT, MessageText.from("hola")));

    expect(sendMessage).toHaveBeenCalledWith(CHAT.value, { text: "hola" }, undefined);
  });

  it("quotes the original message (key and text) when replying to it", async () => {
    const { sender, sendMessage } = setUp();
    const original = makeIncomingMessage("¿cuánto debo?", "WA-ORIGINAL", "584241112233");

    await sender.send(new OutgoingMessage(CHAT, MessageText.from("8,00 dólares")).quoting(original));

    expect(sendMessage).toHaveBeenCalledWith(CHAT.value, { text: "8,00 dólares" }, {
      quoted: {
        key: { remoteJid: CHAT.value, id: "WA-ORIGINAL", fromMe: false },
        message: { conversation: "¿cuánto debo?" },
      },
    });
  });

  it("sends a single photo or video with the text as caption", async () => {
    const { sender, sendMessage } = setUp();
    const caption = MessageText.from("📸 Torta · 12,00 dólares");

    await sender.send(new OutgoingMessage(CHAT, caption, null, [{ kind: MediaKind.VIDEO, data: new Uint8Array([2]), mimeType: "video/mp4" }]));

    expect(sendMessage).toHaveBeenCalledWith(CHAT.value,
      { video: Buffer.from([2]), caption: caption.value, mimetype: "video/mp4" }, undefined);
  });

  it("sends several as one album: the album first, then each file linked to it, caption only on the first", async () => {
    const { sender, sendMessage } = setUp();
    const caption = MessageText.from("📸 Cuaderno · 1,50 euros");

    await sender.send(new OutgoingMessage(CHAT, caption, null, [
      { kind: MediaKind.IMAGE, data: new Uint8Array([1]), mimeType: "image/jpeg" },
      { kind: MediaKind.IMAGE, data: new Uint8Array([2]), mimeType: "image/jpeg" },
      { kind: MediaKind.VIDEO, data: new Uint8Array([3]), mimeType: "video/mp4" },
    ]));

    const albumKey = { remoteJid: "584241112233@s.whatsapp.net", id: "SENT-1", fromMe: true };
    expect(sendMessage.mock.calls.map((call) => (call as unknown[])[1])).toEqual([
      { album: { expectedImageCount: 2, expectedVideoCount: 1 } },
      { image: Buffer.from([1]), caption: caption.value, mimetype: "image/jpeg", albumParentKey: albumKey },
      { image: Buffer.from([2]), mimetype: "image/jpeg", albumParentKey: albumKey },
      { video: Buffer.from([3]), mimetype: "video/mp4", albumParentKey: albumKey },
    ]);
  });
});
