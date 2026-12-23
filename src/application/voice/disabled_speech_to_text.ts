import { TranscriptionDisabled } from "../errors/transcription_disabled.js";
import type { SpeechToText } from "../ports/speech_to_text.js";

/** Objeto nulo: sin key de transcripción, toda nota de voz termina en "no puedo escucharla". */
export class DisabledSpeechToText implements SpeechToText {
  async transcribe(): Promise<string> {
    throw new TranscriptionDisabled();
  }
}
