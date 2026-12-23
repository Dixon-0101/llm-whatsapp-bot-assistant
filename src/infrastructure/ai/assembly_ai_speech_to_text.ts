import { SyncTranscriptError, type AssemblyAI } from "assemblyai";
import { TranscriptionFailed } from "../../application/errors/transcription_failed.js";
import type { AudioClip } from "../../application/ports/audio_clip.js";
import type { SpeechToText } from "../../application/ports/speech_to_text.js";
import type { AudioConverter } from "./audio_converter.js";

export interface AssemblyAiSettings {
  // ISO 639-1 ("es"); sin esto AssemblyAI asume inglés.
  readonly language: string;
  readonly timeoutMs: number;
}

/**
 * Transcripción con la API síncrona de AssemblyAI (`client.sync.transcribe`): una sola petición, sin trabajo
 * guardado que haya que borrar después. Acepta hasta 120 s de audio y SOLO WAV (probado en vivo: el OGG/Opus
 * de WhatsApp da 400 "malformed WAV"), por eso se convierte antes.
 */
export class AssemblyAiSpeechToText implements SpeechToText {
  constructor(
    private readonly client: AssemblyAI,
    private readonly converter: AudioConverter,
    private readonly settings: AssemblyAiSettings,
  ) {}

  async transcribe(audio: AudioClip, hints: readonly string[]): Promise<string> {
    const wav = await this.converter.toWav(audio.data);
    const response = await this.request(wav, hints);
    const text = response.text.trim();
    if (!text) {
      throw new TranscriptionFailed("empty transcript (silence or unintelligible audio)");
    }
    return text;
  }

  private async request(wav: Uint8Array, hints: readonly string[]) {
    try {
      return await this.client.sync.transcribe(
        wav,
        { language_codes: [this.settings.language], keyterms_prompt: [...hints] },
        { timeout: this.settings.timeoutMs },
      );
    } catch (error) {
      // Solo el estado: el mensaje del servicio podría incluir detalles de la petición.
      const status = error instanceof SyncTranscriptError ? `status ${error.status ?? "unknown"}` : "request failed";
      throw new TranscriptionFailed(`AssemblyAI ${status}`);
    }
  }
}
