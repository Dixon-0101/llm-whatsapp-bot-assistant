import { IncomingMessage } from "../domain/incoming_message.js";
import { MessageText } from "../domain/message_text.js";
import { describeError } from "./errors/describe_error.js";
import type { IncomingMessageHandler } from "./incoming_message_handler.js";
import type { Logger } from "./ports/logger.js";

export interface MessageBatchSettings {
  // Silencio que se espera tras el último mensaje antes de responder (la persona terminó de escribir).
  readonly quietMs: number;
  // Tope desde el primer mensaje del grupo: quien escribe sin parar igual recibe respuesta.
  readonly maxWaitMs: number;
}

interface Batch {
  readonly messages: IncomingMessage[];
  readonly startedAt: number;
  timer: NodeJS.Timeout | undefined;
}

/**
 * Junta los mensajes seguidos de un mismo chat y los responde una vez. Caso real: «Agrega esta foto» y la foto
 * llegaron como dos mensajes (la foto tarda en subir); el bot respondía al texto «no me llegó la foto» y luego
 * procesaba la foto. Cada mensaje se registra y se marca leído al llegar; la respuesta sale tras `quietMs` sin
 * mensajes nuevos, o a lo sumo `maxWaitMs` después del primero. Un chat responde de a un grupo a la vez; los chats
 * distintos no se esperan entre sí.
 */
export class MessageBatcher {
  private readonly batches = new Map<string, Batch>();
  private readonly replying = new Map<string, Promise<void>>();

  constructor(
    private readonly handler: IncomingMessageHandler,
    private readonly settings: MessageBatchSettings,
    private readonly logger: Logger,
    private readonly now: () => number = Date.now,
  ) {}

  async push(message: IncomingMessage): Promise<void> {
    if (!(await this.handler.receive(message))) {
      return;
    }
    const chat = message.senderPhone?.digits ?? message.chatId.value;
    const batch = this.batches.get(chat) ?? { messages: [], startedAt: this.now(), timer: undefined };
    this.batches.set(chat, batch);
    batch.messages.push(message);
    clearTimeout(batch.timer);
    const untilCap = this.settings.maxWaitMs - (this.now() - batch.startedAt);
    batch.timer = setTimeout(() => this.flush(chat), Math.max(0, Math.min(this.settings.quietMs, untilCap)));
  }

  private flush(chat: string): void {
    const batch = this.batches.get(chat);
    this.batches.delete(chat);
    if (!batch || batch.messages.length === 0) {
      return;
    }
    const previous = this.replying.get(chat) ?? Promise.resolve();
    const next = previous
      .then(() => this.handler.reply(merge(batch.messages)))
      .then(() => undefined)
      .catch((error: unknown) => this.logger.error("Batched reply failed", { error: describeError(error) }))
      .finally(() => {
        if (this.replying.get(chat) === next) {
          this.replying.delete(chat);
        }
      });
    this.replying.set(chat, next);
  }
}

/**
 * Un solo mensaje con todo el grupo: el texto de cada uno en orden, la última foto o video que traiga alguno, y los
 * datos (id, cita) del último. Los demás ids quedan en `mergedIds` para no repetirlos como historial.
 */
export function merge(messages: readonly IncomingMessage[]): IncomingMessage {
  const last = messages[messages.length - 1];
  if (messages.length === 1) {
    return last;
  }
  return new IncomingMessage({
    ...last,
    text: MessageText.from(messages.map((message) => message.text.value).join("\n")),
    image: last.image ?? [...messages].reverse().find((message) => message.image)?.image ?? null,
    video: last.video ?? [...messages].reverse().find((message) => message.video)?.video ?? null,
    isVoiceNote: messages.some((message) => message.isVoiceNote),
    // El aviso de «no pude escuchar tu nota» es para una nota sola; juntada con texto, va su marcador en el texto.
    voiceNoteProblem: null,
    mergedIds: messages.slice(0, -1).map((message) => message.id),
  });
}
