import type { WAMessage } from "baileys";
import { describeError } from "../../application/errors/describe_error.js";
import { TranscriptionDisabled } from "../../application/errors/transcription_disabled.js";
import type { Logger } from "../../application/ports/logger.js";
import type { SpeechToText } from "../../application/ports/speech_to_text.js";
import type { TranscriptionHints } from "../../application/voice/transcription_hints.js";
import type { IncomingMessage } from "../../domain/incoming_message.js";
import { VoiceNoteProblem } from "../../domain/voice_note_problem.js";
import type { BaileysMessageMapper, VoiceNoteTranscript } from "./baileys_message_mapper.js";
import type { MediaDownloader } from "./media_downloader.js";

const DEFAULT_AUDIO_MIME = "audio/ogg";

export interface VoiceNoteTranscriberSettings {
  readonly maxSeconds: number;
  readonly placeholder: string;
}

/**
 * Convierte una nota de voz en un mensaje de texto: revisa la duración, descarga el audio y lo transcribe.
 * Si algo falla, el mensaje igual sigue su camino, marcado con el problema, para que la asistente responda.
 */
export class VoiceNoteTranscriber {
  constructor(
    private readonly mapper: BaileysMessageMapper,
    private readonly media: MediaDownloader,
    private readonly speech: SpeechToText,
    private readonly hints: TranscriptionHints,
    private readonly settings: VoiceNoteTranscriberSettings,
    private readonly logger: Logger,
  ) {}

  async toIncomingMessage(raw: WAMessage): Promise<IncomingMessage> {
    return this.mapper.toVoiceNoteMessage(raw, await this.transcribe(raw));
  }

  private async transcribe(raw: WAMessage): Promise<VoiceNoteTranscript> {
    const seconds = this.mapper.voiceNoteSeconds(raw);
    if (seconds !== null && seconds > this.settings.maxSeconds) {
      return this.problem(VoiceNoteProblem.TOO_LONG);
    }
    try {
      const data = await this.media.download(raw);
      const mimeType = raw.message?.audioMessage?.mimetype ?? DEFAULT_AUDIO_MIME;
      return { text: await this.speech.transcribe({ data, mimeType }, await this.hints.list()) };
    } catch (error) {
      return this.failed(raw, error);
    }
  }

  private failed(raw: WAMessage, error: unknown): VoiceNoteTranscript {
    if (error instanceof TranscriptionDisabled) {
      return this.problem(VoiceNoteProblem.DISABLED);
    }
    this.logger.warn("Voice note could not be transcribed", { messageId: raw.key.id, error: describeError(error) });
    return this.problem(VoiceNoteProblem.UNREADABLE);
  }

  private problem(problem: VoiceNoteProblem): VoiceNoteTranscript {
    return { problem, placeholder: this.settings.placeholder };
  }
}
