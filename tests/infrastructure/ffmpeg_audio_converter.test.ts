import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { TranscriptionFailed } from "../../src/application/errors/transcription_failed.js";
import { FfmpegAudioConverter } from "../../src/infrastructure/ai/ffmpeg_audio_converter.js";

const hasFfmpeg = (() => {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

// Un tono de 1 s en OGG/Opus, como una nota de voz de WhatsApp.
function oggOpusTone(): Uint8Array {
  return new Uint8Array(execFileSync("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=1",
    "-ac", "1", "-c:a", "libopus", "-f", "ogg", "pipe:1",
  ]));
}

describe.skipIf(!hasFfmpeg)("FfmpegAudioConverter (needs ffmpeg)", () => {
  it("turns WhatsApp OGG/Opus audio into WAV", async () => {
    const wav = await new FfmpegAudioConverter(10_000).toWav(oggOpusTone());
    expect(Buffer.from(wav.subarray(0, 4)).toString()).toBe("RIFF");
    expect(Buffer.from(wav.subarray(8, 12)).toString()).toBe("WAVE");
  });

  it("fails clearly on data that is not audio", async () => {
    await expect(new FfmpegAudioConverter(10_000).toWav(new Uint8Array([1, 2, 3]))).rejects.toThrow(TranscriptionFailed);
  });
});
