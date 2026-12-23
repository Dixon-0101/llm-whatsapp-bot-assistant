import type { ChatId } from "./chat_id.js";
import type { MessageText } from "./message_text.js";
import type { ImageAttachment } from "./image_attachment.js";
import type { MediaAttachment } from "./media_attachment.js";
import type { PhoneNumber } from "./phone_number.js";
import type { VoiceNoteProblem } from "./voice_note_problem.js";

export interface IncomingMessageProps {
  readonly id: string;
  readonly chatId: ChatId;
  readonly text: MessageText;
  readonly receivedAt: Date;
  // Teléfono real del remitente; null si WhatsApp solo entregó un LID sin el número.
  readonly senderPhone: PhoneNumber | null;
  // true si la persona respondió citando un mensaje anterior.
  readonly isReply?: boolean;
  // Texto del mensaje citado (null si no es una cita o si lo citado no era texto).
  readonly quotedText?: string | null;
  // true si el texto viene de transcribir una nota de voz (puede tener errores).
  readonly isVoiceNote?: boolean;
  // Si era una nota de voz que no se pudo usar; el texto es entonces solo un marcador.
  readonly voiceNoteProblem?: VoiceNoteProblem | null;
  // Imagen del mensaje (el texto es entonces su pie de foto o un marcador).
  readonly image?: ImageAttachment | null;
  // Video del mensaje (p. ej. la dueña muestra un producto). No se le pasa al modelo: solo se sabe que vino.
  readonly video?: MediaAttachment | null;
  // Ids de los mensajes anteriores que se juntaron en este (la persona escribió varios seguidos).
  readonly mergedIds?: readonly string[];
}

/** Mensaje de texto que un cliente envió al bot, ya validado y libre de detalles del proveedor. */
export class IncomingMessage {
  readonly id: string;
  readonly chatId: ChatId;
  readonly text: MessageText;
  readonly receivedAt: Date;
  readonly senderPhone: PhoneNumber | null;
  readonly isReply: boolean;
  readonly quotedText: string | null;
  readonly isVoiceNote: boolean;
  readonly voiceNoteProblem: VoiceNoteProblem | null;
  readonly image: ImageAttachment | null;
  readonly video: MediaAttachment | null;
  readonly mergedIds: readonly string[];

  constructor(props: IncomingMessageProps) {
    this.id = props.id;
    this.chatId = props.chatId;
    this.text = props.text;
    this.receivedAt = props.receivedAt;
    this.senderPhone = props.senderPhone;
    this.isReply = props.isReply ?? false;
    this.quotedText = props.quotedText ?? null;
    this.isVoiceNote = props.isVoiceNote ?? false;
    this.voiceNoteProblem = props.voiceNoteProblem ?? null;
    this.image = props.image ?? null;
    this.video = props.video ?? null;
    this.mergedIds = props.mergedIds ?? [];
  }
}
