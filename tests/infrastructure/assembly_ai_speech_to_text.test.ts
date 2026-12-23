import { SyncTranscriptError, type AssemblyAI } from "assemblyai";
import { describe, expect, it, vi } from "vitest";
import { TranscriptionFailed } from "../../src/application/errors/transcription_failed.js";
import { AssemblyAiSpeechToText } from "../../src/infrastructure/ai/assembly_ai_speech_to_text.js";

const AUDIO = { data: new Uint8Array([1, 2, 3]), mimeType: "audio/ogg" };
const WAV_HEADER = [82, 73, 70, 70];

function build(result: unknown) {
  const transcribe = vi.fn(async () => {
    if (result instanceof Error) {
      throw result;
    }
    return result;
  });
  const client = { sync: { transcribe } } as unknown as AssemblyAI;
  const converter = { toWav: async (audio: Uint8Array) => new Uint8Array([...WAV_HEADER, ...audio]) };
  return { speech: new AssemblyAiSpeechToText(client, converter, { language: "es", timeoutMs: 60_000 }), transcribe };
}

describe("AssemblyAiSpeechToText", () => {
  it("converts the audio to WAV and sends it in Spanish with the hints", async () => {
    const { speech, transcribe } = build({ text: " Anótale 5 dólares a Luis. ", words: [], confidence: 0.9 });

    const text = await speech.transcribe(AUDIO, ["Luis", "abono"]);

    expect(text).toBe("Anótale 5 dólares a Luis.");
    expect(transcribe).toHaveBeenCalledWith(
      new Uint8Array([...WAV_HEADER, 1, 2, 3]),
      { language_codes: ["es"], keyterms_prompt: ["Luis", "abono"] },
      { timeout: 60_000 },
    );
  });

  it("fails on an empty transcript (silence)", async () => {
    const { speech } = build({ text: "  ", words: [], confidence: 0 });
    await expect(speech.transcribe(AUDIO, [])).rejects.toThrow(TranscriptionFailed);
  });

  it("reports service errors by status only", async () => {
    const { speech } = build(new SyncTranscriptError("detalles internos", 429));

    const error = await speech.transcribe(AUDIO, []).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(TranscriptionFailed);
    expect((error as Error).message).toBe("Transcription failed: AssemblyAI status 429");
  });
});
