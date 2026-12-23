import { nameKey, tidyName } from "../../../../domain/display_name.js";
import { keyOf, type PaymentMethod } from "../../../../domain/payment_method.js";
import type { PaymentMethodKind } from "../../../../domain/payment_method_kind.js";
import type { PaymentMethodRepository } from "../../../ports/payment_method_repository.js";
import type { AgentTool, ToolResult } from "../../agent_tool.js";
import type { ToolDefinition } from "../../tool_definition.js";
import { textArg } from "../command_tool.js";

/**
 * La dueña deja de recibir por un método («quita el pago móvil Venezuela») o por todos. No se borra: se desactiva.
 * Se busca por tipo y banco, o por el nombre con que se muestra (así se pueden quitar también los cargados como texto
 * libre antes de que existieran los campos).
 */
export class RemovePaymentMethodTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly methods: PaymentMethodRepository,
    // «Pago Móvil» + «Banesco» = el nombre con que se muestra (sirve para los cargados como texto libre).
    private readonly kindNames: Readonly<Record<PaymentMethodKind, string>>,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>): Promise<ToolResult> {
    const active = await this.methods.listActive();
    const targets = args.all === true ? active : await this.find(args, active);
    if (targets.length === 0) {
      return {
        error: "Nothing was removed: no active payment method matches. Retry with a name from this list, or tell the owner.",
        active_methods: active.map((method) => method.name),
      };
    }
    for (const method of targets) {
      await this.methods.save(method.with({ active: false }));
    }
    return { removed: targets.map((method) => method.name), still_active: active.length - targets.length };
  }

  private async find(args: Readonly<Record<string, unknown>>, active: readonly PaymentMethod[]): Promise<PaymentMethod[]> {
    const byKey = await this.methods.findByKey(keyOf(textArg(args, "kind") as PaymentMethodKind, textArg(args, "bank")));
    if (byKey?.active) {
      return [byKey];
    }
    const kind = textArg(args, "kind") as PaymentMethodKind;
    const names = [textArg(args, "name"), [this.kindNames[kind], textArg(args, "bank")].filter(Boolean).join(" ")]
      .map((name) => nameKey(tidyName(name)))
      .filter(Boolean);
    return active.filter((method) => names.includes(nameKey(method.name)));
  }
}
