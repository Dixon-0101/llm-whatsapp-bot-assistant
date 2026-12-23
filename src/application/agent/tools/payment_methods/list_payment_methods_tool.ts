import type { PaymentMethodRepository } from "../../../ports/payment_method_repository.js";
import type { PaymentMethodsText } from "../../../payment_methods/payment_methods_text.js";
import type { AgentTool, ToolResult } from "../../agent_tool.js";
import type { ToolDefinition } from "../../tool_definition.js";

/**
 * Los métodos de pago del comercio ya formateados para WhatsApp (para la dueña, y para el cliente que pregunta cómo
 * pagar). El texto lo arma el código: la asistente lo copia, así no repite ni cambia datos.
 */
export class ListPaymentMethodsTool implements AgentTool {
  readonly changesData = false;

  constructor(
    readonly definition: ToolDefinition,
    private readonly methods: PaymentMethodRepository,
    private readonly text: PaymentMethodsText,
  ) {}

  async execute(): Promise<ToolResult> {
    const methods = await this.methods.listActive();
    if (methods.length === 0) {
      return { formatted: null, note: "No payment methods are configured: do not invent any." };
    }
    return {
      formatted: this.text.format(methods),
      currencies: [...new Set(methods.map((method) => method.currency))],
      note: "Copy `formatted` exactly as is (it is already WhatsApp text). Do not repeat or rewrite its data.",
    };
  }
}
