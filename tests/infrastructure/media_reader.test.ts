import type { WAMessage } from "baileys";
import { describe, expect, it } from "vitest";
import { MediaReader } from "../../src/infrastructure/whatsapp/media_reader.js";
import { MediaKind } from "../../src/domain/media_attachment.js";
import { BaileysMessageMapper } from "../../src/infrastructure/whatsapp/baileys_message_mapper.js";
import { FakeMediaDownloader } from "../fakes/fake_media_downloader.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { TEST_CHAT, TEST_DATE } from "../support/make_incoming_message.js";

const imageMessage = (caption?: string, fileLength = 200): WAMessage => ({
  key: { id: "IMG", remoteJid: TEST_CHAT, fromMe: false },
  message: { imageMessage: { caption, mimetype: "image/jpeg", fileLength } },
  messageTimestamp: 1_790_000_000,
});

function reader(media = new FakeMediaDownloader(new Uint8Array([9, 9]))) {
  const mapper = new BaileysMessageMapper(() => TEST_DATE);
  return { mapper, media, reader: new MediaReader(mapper, media, {
    kind: MediaKind.IMAGE, maxBytes: 1000, noCaptionPlaceholder: "[imagen sin texto]", unreadablePlaceholder: "[imagen ilegible]",
  }, new SilentLogger()) };
}

describe("MediaReader (images)", () => {
  it("attaches the image and uses the caption as the text", async () => {
    const { reader: images, mapper } = reader();
    const message = await images.toIncomingMessage(imageMessage("Asistente, éste es un abono"));

    expect(mapper.isImage(imageMessage())).toBe(true);
    expect(message.text.value).toBe("Asistente, éste es un abono");
    expect(message.image).toEqual({ data: new Uint8Array([9, 9]), mimeType: "image/jpeg" });
  });

  it("uses a placeholder when there is no caption", async () => {
    expect((await reader().reader.toIncomingMessage(imageMessage())).text.value).toBe("[imagen sin texto]");
  });

  it("skips images that are too large without downloading them", async () => {
    const { reader: images, media } = reader();
    const message = await images.toIncomingMessage(imageMessage(undefined, 5000));
    expect(message.image).toBeNull();
    expect(message.text.value).toBe("[imagen ilegible]");
    expect(media.downloads).toBe(0);
  });

  it("keeps the message, without image, when the download fails", async () => {
    const { reader: images } = reader(new FakeMediaDownloader(new Error("expired")));
    const message = await images.toIncomingMessage(imageMessage("mi pago"));
    expect(message.image).toBeNull();
    expect(message.text.value).toBe("mi pago");
  });
});

describe("MediaReader (videos)", () => {
  const videoMessage = (caption?: string, fileLength = 200): WAMessage => ({
    key: { id: "VID", remoteJid: TEST_CHAT, fromMe: false },
    message: { videoMessage: { caption, mimetype: "video/mp4", fileLength } },
    messageTimestamp: 1_790_000_000,
  });

  it("attaches the video (not as an image) with its caption", async () => {
    const mapper = new BaileysMessageMapper(() => TEST_DATE);
    const videos = new MediaReader(mapper, new FakeMediaDownloader(new Uint8Array([7])), {
      kind: MediaKind.VIDEO, maxBytes: 1000, noCaptionPlaceholder: "[video sin texto]", unreadablePlaceholder: "[video ilegible]",
    }, new SilentLogger());

    expect(videos.handles(videoMessage())).toBe(true);
    const message = await videos.toIncomingMessage(videoMessage("video de la torta"));
    expect(message.text.value).toBe("video de la torta");
    expect(message.video).toEqual({ data: new Uint8Array([7]), mimeType: "video/mp4" });
    expect(message.image).toBeNull();
    expect((await videos.toIncomingMessage(videoMessage())).text.value).toBe("[video sin texto]");
  });
});

describe("MediaReader (quoted photos)", () => {
  it("attaches the photo a text message quotes («hice este pago» over the receipt)", async () => {
    const mapper = new BaileysMessageMapper(() => TEST_DATE);
    const downloader = new FakeMediaDownloader(new Uint8Array([5, 5]));
    const images = new MediaReader(mapper, downloader, {
      kind: MediaKind.IMAGE, maxBytes: 1000, noCaptionPlaceholder: "[imagen sin texto]", unreadablePlaceholder: "[imagen ilegible]",
    }, new SilentLogger());
    const raw: WAMessage = {
      key: { id: "TXT", remoteJid: TEST_CHAT, fromMe: false },
      message: { extendedTextMessage: { text: "Hice éste pago", contextInfo: {
        stanzaId: "IMG-OLD", quotedMessage: { imageMessage: { caption: "listo", mimetype: "image/png", fileLength: 100 } } } } },
      messageTimestamp: 1_790_000_000,
    };
    const text = mapper.toIncomingMessage(raw)!;

    const message = await images.withQuotedImage(text, raw);

    expect(message.text.value).toBe("Hice éste pago");
    expect(message.image).toEqual({ data: new Uint8Array([5, 5]), mimeType: "image/png" });
    expect(await images.withQuotedImage(mapper.toIncomingMessage({ ...raw, message: { conversation: "hola" } })!, raw))
      .toMatchObject({ image: { mimeType: "image/png" } });
  });
});
