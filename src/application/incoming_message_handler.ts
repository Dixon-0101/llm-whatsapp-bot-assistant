import type { IncomingMessage } from "../domain/incoming_message.js";
import type { OutgoingMessage } from "../domain/outgoing_message.js";
import { describeError } from "./errors/describe_error.js";
import { MessageNotSent } from "./errors/message_not_sent.js";
import type { EventBus } from "./events/event_bus.js";
import { EventName } from "./events/event_name.js";
import type { Logger } from "./ports/logger.js";
import type { MessageLog } from "./ports/message_log.js";
import type { MessageSender } from "./ports/message_sender.js";
import type { Pacer } from "./ports/pacer.js";
import { ReplyOutcome } from "./reply/reply_outcome.js";
import type { ReplyBuilder } from "./reply/reply_builder.js";
import type { TypingIndicator } from "./reply/typing_indicator.js";
import type { ChatActivity } from "./ports/chat_activity.js";

export interface IncomingMessageHandlerDeps {
  readonly replies: ReplyBuilder;
  readonly sender: MessageSender;
  readonly history: MessageLog;
  readonly pacer: Pacer;
  readonly events: EventBus;
  readonly logger: Logger;
  readonly activity: ChatActivity;
  readonly typing: TypingIndicator;
}

/** Caso de uso: responder una sola vez a cada mensaje entrante (o a varios seguidos, juntados por `MessageBatcher`). */
export class IncomingMessageHandler {
  constructor(private readonly deps: IncomingMessageHandlerDeps) {}

  async handle(message: IncomingMessage): Promise<ReplyOutcome> {
    if (!(await this.receive(message))) {
      return ReplyOutcome.DUPLICATE;
    }
    return this.reply(message);
  }

  /**
   * Registra el mensaje (una sola vez) y lo marca como leído al instante. false si ya se había recibido.
   * Como una persona: lo lee (doble check azul) aunque la respuesta llegue después.
   */
  async receive(message: IncomingMessage): Promise<boolean> {
    const isFirstDelivery = await this.deps.history.claimInbound(message);
    if (!isFirstDelivery) {
      this.deps.logger.debug("Duplicate message ignored", { messageId: message.id });
      return false;
    }
    await this.deps.typing.quietly("mark read", () => this.deps.activity.markRead(message));
    return true;
  }

  /** Escribe («escribiendo…») y responde un mensaje ya recibido (o varios juntados en uno). */
  async reply(message: IncomingMessage): Promise<ReplyOutcome> {
    return this.deps.typing.around(message.chatId, async () => {
      const reply = await this.deps.replies.buildReply(message);
      await this.deps.pacer.waitBeforeReply();
      return this.deliver(message.id, reply);
    });
  }

  // Un solo intento: un reintento ciego podría duplicar el mensaje al cliente.
  private async deliver(messageId: string, reply: OutgoingMessage): Promise<ReplyOutcome> {
    try {
      await this.deps.sender.send(reply);
    } catch (error) {
      return this.reportFailure(messageId, reply, error);
    }
    await this.deps.events.publish(EventName.REPLY_SENT, { messageId });
    return ReplyOutcome.SENT;
  }

  private async reportFailure(
    messageId: string,
    reply: OutgoingMessage,
    error: unknown,
  ): Promise<ReplyOutcome> {
    const outcome = error instanceof MessageNotSent ? ReplyOutcome.NOT_SENT : ReplyOutcome.UNCONFIRMED;
    this.deps.logger.error("Reply delivery failed", {
      messageId,
      chat: reply.chatId.masked(),
      outcome,
      error: describeError(error),
    });
    await this.deps.events.publish(EventName.REPLY_FAILED, { messageId, outcome });
    return outcome;
  }
}
