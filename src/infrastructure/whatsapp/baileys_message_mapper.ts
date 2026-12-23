import {
  isJidBroadcast,
  isJidGroup,
  isJidNewsletter,
  isPnUser,
  jidDecode,
  normalizeMessageContent,
  toNumber,
  type WAMessage,
  type WAMessageContent,
} from "baileys";
import { ChatId } from "../../domain/chat_id.js";
import { IncomingMessage } from "../../domain/incoming_message.js";
import { MessageText } from "../../domain/message_text.js";
import type { ImageAttachment } from "../../domain/image_attachment.js";
import { type MediaAttachment, MediaKind } from "../../domain/media_attachment.js";
import { PhoneNumber } from "../../domain/phone_number.js";
import type { VoiceNoteProblem } from "../../domain/voice_note_problem.js";

const MS_PER_SECOND = 1000;

export interface MediaInfo {
  readonly caption: string | null;
  readonly mimeType: string | null;
  readonly bytes: number | null;
}

/** Resultado de intentar transcribir una nota de voz. */
export type VoiceNoteTranscript = { readonly text: string } | { readonly problem: VoiceNoteProblem; readonly placeholder: string };

/**
 * Traduce un mensaje crudo de Baileys a un `IncomingMessage` del dominio.
 * Devuelve `null` si el mensaje no es para el bot: propio, de grupo, de difusión, de canal o sin texto.
 * Lanza un `DomainError` si el contenido es inválido.
 */
export class BaileysMessageMapper {
  constructor(private readonly now: () => Date) {}

  toIncomingMessage(raw: WAMessage): IncomingMessage | null {
    const { id, remoteJid } = raw.key;
    if (!id || !remoteJid || !this.isFromPrivateChat(raw)) {
      return null;
    }
    const content = normalizeMessageContent(raw.message);
    const text = textOf(content);
    if (!text?.trim()) {
      return null;
    }
    const context = content?.extendedTextMessage?.contextInfo;
    return new IncomingMessage({
      id,
      chatId: ChatId.from(remoteJid),
      text: MessageText.from(text),
      receivedAt: this.receivedAt(raw),
      senderPhone: senderPhoneOf(remoteJid, raw.key.remoteJidAlt),
      isReply: Boolean(context?.stanzaId),
      quotedText: textOf(normalizeMessageContent(context?.quotedMessage))?.trim() || null,
    });
  }

  /** Nota de voz (o audio) de una persona en un chat privado: la que vale la pena transcribir. */
  isVoiceNote(raw: WAMessage): boolean {
    return this.isFromPrivateChat(raw) && Boolean(normalizeMessageContent(raw.message)?.audioMessage);
  }

  voiceNoteSeconds(raw: WAMessage): number | null {
    return normalizeMessageContent(raw.message)?.audioMessage?.seconds ?? null;
  }

  /** Mensaje entrante a partir de una nota de voz ya transcrita (o con el motivo por el que no se pudo). */
  toVoiceNoteMessage(raw: WAMessage, transcript: VoiceNoteTranscript): IncomingMessage {
    const { id, remoteJid } = raw.key;
    if (!id || !remoteJid) {
      throw new Error("Voice note without id or chat");
    }
    const isTranscribed = "text" in transcript;
    return new IncomingMessage({
      id,
      chatId: ChatId.from(remoteJid),
      text: MessageText.from(isTranscribed ? transcript.text : transcript.placeholder),
      receivedAt: this.receivedAt(raw),
      senderPhone: senderPhoneOf(remoteJid, raw.key.remoteJidAlt),
      isVoiceNote: true,
      voiceNoteProblem: isTranscribed ? null : transcript.problem,
    });
  }

  /** Imagen de una persona en un chat privado (p. ej. un comprobante). */
  isImage(raw: WAMessage): boolean {
    return this.isMedia(raw, MediaKind.IMAGE);
  }

  /** Foto o video de una persona en un chat privado. */
  isMedia(raw: WAMessage, kind: MediaKind): boolean {
    return this.isFromPrivateChat(raw) && Boolean(mediaContent(raw, kind));
  }

  imageInfo(raw: WAMessage): MediaInfo {
    return this.mediaInfo(raw, MediaKind.IMAGE);
  }

  mediaInfo(raw: WAMessage, kind: MediaKind): MediaInfo {
    const media = mediaContent(raw, kind);
    return {
      caption: media?.caption?.trim() || null,
      mimeType: media?.mimetype ?? null,
      bytes: media?.fileLength ? Number(media.fileLength) : null,
    };
  }

  /**
   * Si el mensaje responde citando una foto («hice este pago» sobre la captura), un mensaje armado con esa foto para
   * poder descargarla (WhatsApp manda en la cita las claves del archivo). null si no cita una foto.
   */
  quotedImage(raw: WAMessage): WAMessage | null {
    const content = normalizeMessageContent(raw.message);
    const context = content?.extendedTextMessage?.contextInfo ?? content?.imageMessage?.contextInfo;
    const image = normalizeMessageContent(context?.quotedMessage)?.imageMessage;
    if (!image || !context?.stanzaId || !raw.key.remoteJid) {
      return null;
    }
    return {
      key: { remoteJid: raw.key.remoteJid, id: context.stanzaId, fromMe: false, participant: context.participant },
      message: { imageMessage: image },
    };
  }

  /** Mensaje entrante con imagen: el texto es el pie de foto, o `placeholder` si no trae. */
  toImageMessage(raw: WAMessage, image: ImageAttachment | null, placeholder: string): IncomingMessage {
    return this.toMediaMessage(raw, MediaKind.IMAGE, image, placeholder);
  }

  /** Mensaje entrante con foto o video adjunto: el texto es el pie de foto, o `placeholder` si no trae. */
  toMediaMessage(raw: WAMessage, kind: MediaKind, file: MediaAttachment | null, placeholder: string): IncomingMessage {
    const { id, remoteJid } = raw.key;
    if (!id || !remoteJid) {
      throw new Error("Media message without id or chat");
    }
    const context = mediaContent(raw, kind)?.contextInfo;
    return new IncomingMessage({
      id,
      chatId: ChatId.from(remoteJid),
      text: MessageText.from(this.mediaInfo(raw, kind).caption ?? placeholder),
      receivedAt: this.receivedAt(raw),
      senderPhone: senderPhoneOf(remoteJid, raw.key.remoteJidAlt),
      isReply: Boolean(context?.stanzaId),
      quotedText: textOf(normalizeMessageContent(context?.quotedMessage))?.trim() || null,
      ...(kind === MediaKind.VIDEO ? { video: file } : { image: file }),
    });
  }

  private isFromPrivateChat(raw: WAMessage): boolean {
    const { id, remoteJid, fromMe } = raw.key;
    return Boolean(id && remoteJid && !fromMe && isPrivateChat(remoteJid));
  }

  private receivedAt(raw: WAMessage): Date {
    const seconds = toNumber(raw.messageTimestamp);
    return seconds > 0 ? new Date(seconds * MS_PER_SECOND) : this.now();
  }
}

function isPrivateChat(jid: string): boolean {
  return !isJidGroup(jid) && !isJidBroadcast(jid) && !isJidNewsletter(jid);
}

function mediaContent(raw: WAMessage, kind: MediaKind) {
  const content = normalizeMessageContent(raw.message);
  return kind === MediaKind.VIDEO ? content?.videoMessage : content?.imageMessage;
}

// Recibe el contenido ya pasado por normalizeMessageContent (desenvuelve temporales y "ver una vez").
function textOf(content: WAMessageContent | null | undefined): string | undefined {
  return content?.conversation ?? content?.extendedTextMessage?.text ?? undefined;
}

// Desde Baileys 7 el chat puede venir como LID (`@lid`); el número real llega entonces en `remoteJidAlt`.
function senderPhoneOf(remoteJid: string, alternateJid: string | undefined): PhoneNumber | null {
  const phoneJid = [remoteJid, alternateJid].find((jid) => isPnUser(jid));
  const digits = jidDecode(phoneJid)?.user;
  if (!digits) {
    return null;
  }
  try {
    return PhoneNumber.fromInternational(digits);
  } catch {
    return null;
  }
}
