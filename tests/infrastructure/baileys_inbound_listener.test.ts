import type { WAMessage } from "baileys";
import { describe, expect, it } from "vitest";
import { EventName } from "../../src/application/events/event_name.js";
import { InMemoryEventBus } from "../../src/infrastructure/events/in_memory_event_bus.js";
import { BaileysInboundListener } from "../../src/infrastructure/whatsapp/baileys_inbound_listener.js";
import { BaileysMessageMapper } from "../../src/infrastructure/whatsapp/baileys_message_mapper.js";
import { FakeSpeechToText } from "../fakes/fake_speech_to_text.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { buildTranscriber, voiceNote } from "../support/voice_note_fixtures.js";
import { TEST_CHAT, TEST_DATE } from "../support/make_incoming_message.js";

function rawText(id: string, text: string): WAMessage {
  return { key: { id, remoteJid: TEST_CHAT, fromMe: false }, message: { conversation: text } };
}

function buildListener() {
  const logger = new SilentLogger();
  const events = new InMemoryEventBus(logger);
  const received: string[] = [];
  const texts: string[] = [];
  events.subscribe(EventName.MESSAGE_RECEIVED, async ({ message }) => {
    received.push(message.id);
    texts.push(message.text.value);
  });
  const { transcriber, imageReader } = buildTranscriber(new FakeSpeechToText("quiero productos"));
  const listener = new BaileysInboundListener(new BaileysMessageMapper(() => TEST_DATE), events, logger, transcriber, [imageReader]);
  return { listener, received, texts, logger };
}

describe("BaileysInboundListener", () => {
  it("publishes message.received for live messages", async () => {
    const { listener, received } = buildListener();
    await listener.onUpsert([rawText("A", "hola"), rawText("B", "ayuda")], "notify");
    expect(received).toEqual(["A", "B"]);
  });

  it("ignores history sync messages", async () => {
    const { listener, received } = buildListener();
    await listener.onUpsert([rawText("A", "hola")], "append");
    expect(received).toEqual([]);
  });

  it("skips invalid messages with a warning and keeps going", async () => {
    const { listener, received, logger } = buildListener();
    await listener.onUpsert([rawText("A", "a".repeat(70_000)), rawText("B", "hola")], "notify");
    expect(received).toEqual(["B"]);
    expect(logger.entries.some((entry) => entry.level === "warn")).toBe(true);
  });

  it("publishes voice notes as transcribed text", async () => {
    const { listener, received, texts } = buildListener();
    await listener.onUpsert([voiceNote(8, "V1")], "notify");
    expect(received).toEqual(["V1"]);
    expect(texts).toEqual(["quiero productos"]);
  });
});
