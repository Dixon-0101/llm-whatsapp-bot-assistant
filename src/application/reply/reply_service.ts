import type { Intent } from "../../domain/intent.js";
import type { IncomingMessage } from "../../domain/incoming_message.js";
import type { OutgoingMessage } from "../../domain/outgoing_message.js";
import type { IntentClassifier } from "../intent/intent_classifier.js";
import type { ReplyBuilder } from "./reply_builder.js";
import type { ReplyStrategy } from "./reply_strategy.js";

/** Respuestas a clientes: elige la estrategia según la intención; si no hay, usa la de respaldo. */
export class ReplyService implements ReplyBuilder {
  constructor(
    private readonly classifier: IntentClassifier,
    private readonly strategies: ReadonlyMap<Intent, ReplyStrategy>,
    private readonly fallback: ReplyStrategy,
  ) {}

  async buildReply(message: IncomingMessage): Promise<OutgoingMessage> {
    const intent = this.classifier.classify(message.text);
    const strategy = this.strategies.get(intent) ?? this.fallback;
    return strategy.buildReply(message);
  }
}
