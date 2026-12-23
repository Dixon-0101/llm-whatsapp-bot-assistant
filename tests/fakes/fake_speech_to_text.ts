import type { AudioClip } from "../../src/application/ports/audio_clip.js";
import type { SpeechToText } from "../../src/application/ports/speech_to_text.js";

/** Transcriptor falso: devuelve el texto indicado o lanza el error indicado; guarda lo que recibió. */
export class FakeSpeechToText implements SpeechToText {
  readonly calls: { audio: AudioClip; hints: readonly string[] }[] = [];

  constructor(private readonly result: string | Error) {}

  async transcribe(audio: AudioClip, hints: readonly string[]): Promise<string> {
    this.calls.push({ audio, hints });
    if (this.result instanceof Error) {
      throw this.result;
    }
    return this.result;
  }
}
