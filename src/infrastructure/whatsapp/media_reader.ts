import type { WAMessage } from "baileys";
import { describeError } from "../../application/errors/describe_error.js";
import type { Logger } from "../../application/ports/logger.js";
import { IncomingMessage } from "../../domain/incoming_message.js";
import { type MediaAttachment, MediaKind } from "../../domain/media_attachment.js";
import type { BaileysMessageMapper } from "./baileys_message_mapper.js";
import type { MediaDownloader } from "./media_downloader.js";

const DEFAULT_MIME: Record<MediaKind, string> = { [MediaKind.IMAGE]: "image/jpeg", [MediaKind.VIDEO]: "video/mp4" };

export interface MediaReaderSettings {
  readonly kind: MediaKind;
  readonly maxBytes: number;
  // Texto si no trae pie de foto, o si no se pudo abrir.
  readonly noCaptionPlaceholder: string;
  readonly unreadablePlaceholder: string;
}

/**
 * Convierte un mensaje con foto o video en un mensaje entrante con el archivo adjunto (fotos: para que el modelo las
 * vea, p. ej. un comprobante; ambos: para guardarlos como foto de un producto). Si es muy grande o no se puede
 * descargar, el mensaje sigue sin archivo y con un marcador, para que la asistente pida reenviarlo.
 */
export class MediaReader {
  constructor(
    private readonly mapper: BaileysMessageMapper,
    private readonly media: MediaDownloader,
    private readonly settings: MediaReaderSettings,
    private readonly logger: Logger,
  ) {}

  handles(raw: WAMessage): boolean {
    return this.mapper.isMedia(raw, this.settings.kind);
  }

  async toIncomingMessage(raw: WAMessage): Promise<IncomingMessage> {
    const file = await this.download(raw);
    const placeholder = file ? this.settings.noCaptionPlaceholder : this.settings.unreadablePlaceholder;
    return this.mapper.toMediaMessage(raw, this.settings.kind, file, placeholder);
  }

  /** Al mensaje de texto que cita una foto le adjunta esa foto (así se lee un comprobante enviado antes). */
  async withQuotedImage(message: IncomingMessage, raw: WAMessage): Promise<IncomingMessage> {
    const quoted = this.settings.kind === MediaKind.IMAGE && !message.image ? this.mapper.quotedImage(raw) : null;
    const image = quoted ? await this.download(quoted) : null;
    return image ? new IncomingMessage({ ...message, image }) : message;
  }

  private async download(raw: WAMessage): Promise<MediaAttachment | null> {
    const { kind, maxBytes } = this.settings;
    const info = this.mapper.mediaInfo(raw, kind);
    if (info.bytes !== null && info.bytes > maxBytes) {
      this.logger.warn("Media too large, ignored", { kind, messageId: raw.key.id, bytes: info.bytes });
      return null;
    }
    try {
      return { data: await this.media.download(raw), mimeType: info.mimeType ?? DEFAULT_MIME[kind] };
    } catch (error) {
      this.logger.warn("Media could not be downloaded", { kind, messageId: raw.key.id, error: describeError(error) });
      return null;
    }
  }
}
