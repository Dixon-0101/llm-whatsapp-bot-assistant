import type { AudioClip } from "./audio_clip.js";

/**
 * Convierte audio en texto (hoy AssemblyAI). Lanza `TranscriptionFailed` si no lo logra.
 * `hints` son palabras que probablemente aparecen (nombres, apodos, términos del negocio).
 */
export interface SpeechToText {
  transcribe(audio: AudioClip, hints: readonly string[]): Promise<string>;
}
