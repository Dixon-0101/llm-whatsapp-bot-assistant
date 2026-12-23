import type { IncomingMessage } from "../../domain/incoming_message.js";
import { MessageText } from "../../domain/message_text.js";
import { OutgoingMessage } from "../../domain/outgoing_message.js";
import { describeError } from "../errors/describe_error.js";
import type { ConversationHistory } from "../ports/conversation_history.js";
import type { Logger } from "../ports/logger.js";
import type { OwnerDirectory } from "../ports/owner_directory.js";
import type { ReplyBuilder } from "../reply/reply_builder.js";
import { renderTemplate } from "../text/render_template.js";
import type { AssistantPrompts } from "./assistant_prompts.js";
import type { ChatModel } from "./chat_model.js";
import type { ToolBox } from "./tool_box.js";
import type { CustomerSpeaker } from "./customer_speaker.js";
import type { OwnerPromiseGuard } from "./owner_promise_guard.js";
import type { ToolBoxFactory } from "./tool_box_factory.js";

const MS_PER_HOUR = 60 * 60 * 1000;
const PROMPT_SEPARATOR = "\n\n";

export interface HistoryWindow {
  readonly maxMessages: number;
  readonly maxAgeHours: number;
}

export interface AssistantReplyBuilderDeps {
  readonly model: ChatModel;
  readonly owners: OwnerDirectory;
  readonly ownerTools: ToolBoxFactory;
  readonly customerTools: ToolBoxFactory;
  readonly prompts: AssistantPrompts;
  readonly ownerName: string;
  readonly history: ConversationHistory;
  readonly window: HistoryWindow;
  // Respuestas sin IA (comandos de texto) cuando el modelo no está disponible…
  readonly fallback: ReplyBuilder;
  // …solo si el mensaje es algo que entienden sin IA (p. ej. "abono Maria 400 bs" de la dueña).
  readonly worksWithoutModel: (message: IncomingMessage, isOwner: boolean) => boolean;
  // Si no, se dice que hubo un problema y que repita (no la ayuda de comandos ni un "lo reviso" falso).
  readonly unavailableTexts: { readonly owner: string; readonly customer: string };
  // Textos si el modelo falló después de cambiar datos (no se reintenta nada): uno por rol, porque
  // al cliente no se le puede pedir que "revise las deudas".
  readonly partialFailureTexts: { readonly owner: string; readonly customer: string };
  readonly today: () => string;
  readonly now: () => Date;
  readonly logger: Logger;
  // Solo con clientes: si promete avisarle a la dueña sin hacerlo, se le avisa igual.
  readonly ownerPromises?: OwnerPromiseGuard;
  // Con clientes: quién escribe (registrado y con qué nombre, o no registrado).
  readonly customerSpeaker?: CustomerSpeaker;
}

/**
 * La asistente con lenguaje natural: el modelo entiende el mensaje y actúa solo mediante las
 * herramientas del rol de quien escribe. La dueña tiene herramientas de administración; un cliente,
 * solo de consulta de lo suyo y para avisarle a la dueña.
 */
export class AssistantReplyBuilder implements ReplyBuilder {
  constructor(private readonly deps: AssistantReplyBuilderDeps) {}

  async buildReply(message: IncomingMessage): Promise<OutgoingMessage> {
    const isOwner = this.deps.owners.isOwner(message.senderPhone);
    const tools = (isOwner ? this.deps.ownerTools : this.deps.customerTools).forMessage(message);
    try {
      const text = await this.ask(message, isOwner ? this.ownerPrompt(message) : await this.customerPrompt(message), tools);
      if (!isOwner) {
        await this.deps.ownerPromises?.keep(message.text.value, text, tools);
      }
      return new OutgoingMessage(message.chatId, MessageText.from(text));
    } catch (error) {
      return this.recover(message, tools, isOwner, error);
    }
  }

  private async customerPrompt(message: IncomingMessage): Promise<string> {
    const speaker = await this.deps.customerSpeaker?.lineFor(message);
    return speaker ? `${this.deps.prompts.customer}\n\n${speaker}` : this.deps.prompts.customer;
  }

  // Un administrador con nombre distinto al de la dueña (p. ej. el desarrollador) no es tratado como ella.
  private ownerPrompt(message: IncomingMessage): string {
    const speaker = this.deps.owners.nameOf(message.senderPhone);
    const isDelegate = speaker !== null && speaker !== this.deps.ownerName;
    const speakerLine = isDelegate
      ? renderTemplate(this.deps.prompts.delegateSpeakerLine, { speaker })
      : this.deps.prompts.ownerSpeakerLine;
    return renderTemplate(this.deps.prompts.owner, { speaker_line: speakerLine });
  }

  private async ask(message: IncomingMessage, prompt: string, tools: ToolBox): Promise<string> {
    const since = new Date(this.deps.now().getTime() - this.deps.window.maxAgeHours * MS_PER_HOUR);
    const history = await this.deps.history.recentTurns(message, this.deps.window.maxMessages, since);
    const today = renderTemplate(this.deps.prompts.todayLine, { date: this.deps.today() });
    return this.deps.model.reply({
      systemPrompt: `${prompt}${PROMPT_SEPARATOR}${today}`,
      history,
      userMessage: this.userMessage(message),
      images: message.image ? [message.image] : [],
      tools,
    });
  }

  // Si la persona citó un mensaje, el modelo necesita saber cuál para entender "¿y esto?".
  private userMessage(message: IncomingMessage): string {
    const spoken = message.isVoiceNote
      ? renderTemplate(this.deps.prompts.voiceNote, { text: message.text.value })
      : message.text.value;
    const text = message.video ? renderTemplate(this.deps.prompts.videoAttached, { text: spoken }) : spoken;
    if (!message.quotedText) {
      return text;
    }
    return renderTemplate(this.deps.prompts.quotedMessage, { quoted: message.quotedText, text });
  }

  // Si el modelo ya cambió datos, repetir con los comandos podría duplicar una venta: se avisa y ya.
  private async recover(
    message: IncomingMessage,
    tools: ToolBox,
    isOwner: boolean,
    error: unknown,
  ): Promise<OutgoingMessage> {
    this.deps.logger.error("Assistant reply failed", {
      messageId: message.id,
      changedData: tools.changedData,
      error: describeError(error),
    });
    if (tools.changedData) {
      const texts = this.deps.partialFailureTexts;
      return new OutgoingMessage(message.chatId, MessageText.from(isOwner ? texts.owner : texts.customer));
    }
    if (this.deps.worksWithoutModel(message, isOwner)) {
      return this.deps.fallback.buildReply(message);
    }
    const texts = this.deps.unavailableTexts;
    return new OutgoingMessage(message.chatId, MessageText.from(isOwner ? texts.owner : texts.customer));
  }
}
