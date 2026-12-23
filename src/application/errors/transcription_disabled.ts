import { TranscriptionFailed } from "./transcription_failed.js";

/** No hay servicio de transcripción configurado. */
export class TranscriptionDisabled extends TranscriptionFailed {
  constructor() {
    super("speech-to-text is not configured");
  }
}
