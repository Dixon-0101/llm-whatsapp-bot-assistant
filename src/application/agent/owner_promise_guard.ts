import { describeError } from "../errors/describe_error.js";
import type { Logger } from "../ports/logger.js";
import { renderTemplate } from "../text/render_template.js";
import type { ToolBox } from "./tool_box.js";

const SENTENCE = /[^.!?¡¿\n]+[.!?]*/g;

export interface OwnerPromiseSettings {
  // Frase en que la asistente promete preguntarle o avisarle algo a la dueña («le voy a preguntar a Ana»).
  readonly promise: RegExp;
  // Frase que solo lo ofrece («si quieres, le pregunto»): no cuenta como promesa.
  readonly offer: RegExp;
  readonly forwardTool: string;
  // Resumen para la dueña. Marcadores {text} (lo que escribió el cliente) {reply} (lo que respondió la asistente).
  readonly summary: string;
}

/**
 * Red de seguridad: si la asistente le dice a un cliente que le va a preguntar o avisar algo a la dueña y no usó la
 * herramienta para eso, se le avisa igual. El modelo lo prometía sin hacerlo (3 de 3 en una prueba): así la
 * promesa siempre se cumple.
 */
export class OwnerPromiseGuard {
  constructor(
    private readonly settings: OwnerPromiseSettings,
    private readonly logger: Logger,
  ) {}

  async keep(customerText: string, reply: string, tools: ToolBox): Promise<void> {
    if (tools.wasCalled(this.settings.forwardTool) || !this.promises(reply)) {
      return;
    }
    try {
      await tools.run(this.settings.forwardTool, {
        summary: renderTemplate(this.settings.summary, { text: customerText, reply }),
      });
      this.logger.info("Kept a promise to tell the owner");
    } catch (error) {
      this.logger.error("Could not keep a promise to tell the owner", { error: describeError(error) });
    }
  }

  private promises(reply: string): boolean {
    return (reply.match(SENTENCE) ?? [])
      .some((sentence) => !sentence.includes("?") && this.settings.promise.test(sentence) && !this.settings.offer.test(sentence));
  }
}
