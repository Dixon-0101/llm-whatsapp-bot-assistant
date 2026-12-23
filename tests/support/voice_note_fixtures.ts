import type { WAMessage } from "baileys";
import { TranscriptionHints } from "../../src/application/voice/transcription_hints.js";
import type { SpeechToText } from "../../src/application/ports/speech_to_text.js";
import { BaileysMessageMapper } from "../../src/infrastructure/whatsapp/baileys_message_mapper.js";
import type { MediaDownloader } from "../../src/infrastructure/whatsapp/media_downloader.js";
import { VoiceNoteTranscriber } from "../../src/infrastructure/whatsapp/voice_note_transcriber.js";
import { MediaReader } from "../../src/infrastructure/whatsapp/media_reader.js";
import { MediaKind } from "../../src/domain/media_attachment.js";
import { FakeMediaDownloader } from "../fakes/fake_media_downloader.js";
import { InMemoryCustomerRepository } from "../fakes/in_memory_customer_repository.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { TEST_CHAT, TEST_DATE } from "./make_incoming_message.js";

export const PLACEHOLDER = "[nota de voz sin transcribir]";

export function voiceNote(seconds = 8, id = "VOICE-1", chat = TEST_CHAT): WAMessage {
  return {
    key: { id, remoteJid: chat, fromMe: false },
    message: { audioMessage: { ptt: true, seconds, mimetype: "audio/ogg; codecs=opus" } },
    messageTimestamp: 1_790_000_000,
  };
}

export function buildTranscriber(speech: SpeechToText, media: MediaDownloader = new FakeMediaDownloader()) {
  const customers = new InMemoryCustomerRepository();
  const logger = new SilentLogger();
  const mapper = new BaileysMessageMapper(() => TEST_DATE);
  const transcriber = new VoiceNoteTranscriber(
    mapper, media, speech, new TranscriptionHints(customers, ["Tienda Demo", "abono"]),
    { maxSeconds: 120, placeholder: PLACEHOLDER }, logger,
  );
  const imageReader = new MediaReader(mapper, media, {
    kind: MediaKind.IMAGE, maxBytes: 1000, noCaptionPlaceholder: "[imagen sin texto]", unreadablePlaceholder: "[imagen ilegible]",
  }, logger);
  return { transcriber, customers, logger, mapper, imageReader };
}
