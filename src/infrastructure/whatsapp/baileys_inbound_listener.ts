import type { MessageUpsertType, WAMessage, WASocket } from "baileys";
import { describeError } from "../../application/errors/describe_error.js";
import type { EventBus } from "../../application/events/event_bus.js";
import { EventName } from "../../application/events/event_name.js";
import type { Logger } from "../../application/ports/logger.js";
import { DomainError } from "../../domain/domain_error.js";
import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { BaileysMessageMapper } from "./baileys_message_mapper.js";
import type { SocketListener } from "./socket_listener.js";
import type { MediaReader } from "./media_reader.js";
import type { VoiceNoteTranscriber } from "./voice_note_transcriber.js";

// "append" son mensajes históricos o sincronizados desde otro dispositivo: no se responden.
const LIVE_UPSERT_TYPE: MessageUpsertType = "notify";

/** Escucha los mensajes nuevos del socket y publica `message.received` por cada uno relevante. */
export class BaileysInboundListener implements SocketListener {
  constructor(
    private readonly mapper: BaileysMessageMapper,
    private readonly events: EventBus,
    private readonly logger: Logger,
    private readonly voiceNotes: VoiceNoteTranscriber,
    // Fotos y videos (cada lector sabe cuáles le tocan).
    private readonly media: readonly MediaReader[],
  ) {}

  attach(socket: WASocket): void {
    socket.ev.on("messages.upsert", ({ messages, type }) => {
      this.onUpsert(messages, type).catch((error: unknown) => {
        this.logger.error("Failed to process incoming messages", { error: describeError(error) });
      });
    });
  }

  async onUpsert(messages: readonly WAMessage[], type: MessageUpsertType): Promise<void> {
    if (type !== LIVE_UPSERT_TYPE) {
      return;
    }
    for (const raw of messages) {
      await this.publishIfRelevant(raw);
    }
  }

  private async publishIfRelevant(raw: WAMessage): Promise<void> {
    const message = await this.read(raw);
    if (!message) {
      return;
    }
    await this.events.publish(EventName.MESSAGE_RECEIVED, { message });
  }

  private async read(raw: WAMessage): Promise<IncomingMessage | null> {
    if (this.mapper.isVoiceNote(raw)) {
      return this.voiceNotes.toIncomingMessage(raw);
    }
    const reader = this.media.find((candidate) => candidate.handles(raw));
    if (reader) {
      return reader.toIncomingMessage(raw);
    }
    const message = this.toIncomingMessage(raw);
    return message?.isReply ? this.withQuotedMedia(message, raw) : message;
  }

  // Responde citando una foto: se le adjunta (p. ej. «hice este pago» sobre la captura del comprobante).
  private async withQuotedMedia(message: IncomingMessage, raw: WAMessage): Promise<IncomingMessage> {
    let result = message;
    for (const reader of this.media) {
      result = await reader.withQuotedImage(result, raw);
    }
    return result;
  }

  private toIncomingMessage(raw: WAMessage): IncomingMessage | null {
    try {
      return this.mapper.toIncomingMessage(raw);
    } catch (error) {
      if (!(error instanceof DomainError)) {
        throw error;
      }
      this.logger.warn("Invalid incoming message ignored", { error: describeError(error) });
      return null;
    }
  }
}
