import { describe, expect, it } from "vitest";
import { TranscriptionDisabled } from "../../src/application/errors/transcription_disabled.js";
import { TranscriptionFailed } from "../../src/application/errors/transcription_failed.js";
import { VoiceNoteProblem } from "../../src/domain/voice_note_problem.js";
import { FakeMediaDownloader } from "../fakes/fake_media_downloader.js";
import { FakeSpeechToText } from "../fakes/fake_speech_to_text.js";
import { makeCustomer } from "../support/debt_fixtures.js";
import { buildTranscriber, PLACEHOLDER, voiceNote } from "../support/voice_note_fixtures.js";

describe("VoiceNoteTranscriber", () => {
  it("turns a voice note into a text message marked as voice", async () => {
    const speech = new FakeSpeechToText("anótale 5 dólares a Luis");
    const { transcriber } = buildTranscriber(speech);

    const message = await transcriber.toIncomingMessage(voiceNote());

    expect(message.text.value).toBe("anótale 5 dólares a Luis");
    expect(message.isVoiceNote).toBe(true);
    expect(message.voiceNoteProblem).toBeNull();
    expect(speech.calls[0].audio).toEqual({ data: new Uint8Array([1, 2, 3]), mimeType: "audio/ogg; codecs=opus" });
  });

  it("gives the transcriber the business terms and the customers' nicknames", async () => {
    const speech = new FakeSpeechToText("hola");
    const { transcriber, customers } = buildTranscriber(speech);
    await customers.add(makeCustomer("Luis", "584125550303", "c1"));

    await transcriber.toIncomingMessage(voiceNote());

    expect(speech.calls[0].hints).toEqual(["Tienda Demo", "abono", "Luis"]);
  });

  it("does not download or transcribe a note that is too long", async () => {
    const speech = new FakeSpeechToText("no debería llegar aquí");
    const media = new FakeMediaDownloader();
    const { transcriber } = buildTranscriber(speech, media);

    const message = await transcriber.toIncomingMessage(voiceNote(121));

    expect(message.voiceNoteProblem).toBe(VoiceNoteProblem.TOO_LONG);
    expect(message.text.value).toBe(PLACEHOLDER);
    expect(media.downloads).toBe(0);
    expect(speech.calls).toHaveLength(0);
  });

  it("marks the note as unreadable when the download or the transcription fails, and logs it", async () => {
    const failingDownload = buildTranscriber(new FakeSpeechToText("x"), new FakeMediaDownloader(new Error("expired")));
    const failingSpeech = buildTranscriber(new FakeSpeechToText(new TranscriptionFailed("AssemblyAI status 500")));

    const first = await failingDownload.transcriber.toIncomingMessage(voiceNote());
    const second = await failingSpeech.transcriber.toIncomingMessage(voiceNote());

    expect(first.voiceNoteProblem).toBe(VoiceNoteProblem.UNREADABLE);
    expect(second.voiceNoteProblem).toBe(VoiceNoteProblem.UNREADABLE);
    expect(failingSpeech.logger.entries.some((entry) => entry.message === "Voice note could not be transcribed")).toBe(true);
  });

  it("says transcription is disabled when there is no key", async () => {
    const { transcriber } = buildTranscriber(new FakeSpeechToText(new TranscriptionDisabled()));
    expect((await transcriber.toIncomingMessage(voiceNote())).voiceNoteProblem).toBe(VoiceNoteProblem.DISABLED);
  });
});

describe("BaileysMessageMapper voice notes", () => {
  it("recognizes voice notes only in private chats from other people", () => {
    const { mapper } = buildTranscriber(new FakeSpeechToText("x"));
    const own = { ...voiceNote(), key: { ...voiceNote().key, fromMe: true } };

    expect(mapper.isVoiceNote(voiceNote())).toBe(true);
    expect(mapper.isVoiceNote(voiceNote(8, "G", "123-456@g.us"))).toBe(false);
    expect(mapper.isVoiceNote(own)).toBe(false);
    expect(mapper.toIncomingMessage(voiceNote())).toBeNull();
  });
});
