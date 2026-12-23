import type { Currency } from "../../../domain/currency.js";
import { DomainError } from "../../../domain/domain_error.js";
import { Money } from "../../../domain/money.js";
import { PaymentReference } from "../../../domain/payment_reference.js";
import { CommandRejected } from "../../commands/command_rejected.js";
import type { CustomerFinder } from "../../commands/customer_finder.js";
import type { RecordPaymentCommand } from "../../commands/record_payment_command.js";
import { DuplicatePaymentReference } from "../../errors/duplicate_payment_reference.js";
import { ExchangeRateUnavailable } from "../../errors/exchange_rate_unavailable.js";
import type { AgentTool, ToolResult } from "../agent_tool.js";
import type { ToolContext } from "../tool_context.js";
import type { ToolDefinition } from "../tool_definition.js";
import { textArg } from "./command_tool.js";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Abono anotado por la dueña. A diferencia del comando de texto, acepta la referencia bancaria y la fecha del
 * pago: así, cuando confirma un pago que un cliente avisó por texto («sí me llegó, ref 7249»), queda con su
 * referencia (no se puede duplicar ni anular por error otro pago) y con la tasa de ese día.
 */
export class RecordPaymentTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly command: RecordPaymentCommand,
    private readonly finder: CustomerFinder,
    private readonly currencies: ReadonlySet<string>,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    const currency = textArg(args, "currency").toUpperCase();
    if (!this.currencies.has(currency)) {
      return { error: "currency must be USD, VES or EUR" };
    }
    const paidOn = textArg(args, "paid_on");
    if (paidOn && !ISO_DATE.test(paidOn)) {
      return { error: "paid_on must be YYYY-MM-DD" };
    }
    try {
      const customer = await this.finder.byNickname(textArg(args, "nickname"));
      const reference = textArg(args, "reference");
      return {
        result: await this.command.record({
          customer,
          paid: Money.parsePositive(textArg(args, "amount"), currency as Currency),
          paidOn: paidOn || null,
          reference: reference ? PaymentReference.from(reference) : null,
          note: null,
          operationId: context.nextOperationId(),
        }),
      };
    } catch (error) {
      return explain(error, this.command.usage);
    }
  }
}

function explain(error: unknown, usage: string): ToolResult {
  if (error instanceof CommandRejected) {
    return { result: error.reply };
  }
  if (error instanceof DuplicatePaymentReference) {
    return { error: "A payment with this reference was already recorded: do not record it again." };
  }
  if (error instanceof ExchangeRateUnavailable) {
    return { error: "The BCV rate is not available now: tell the owner to try again in a moment." };
  }
  if (error instanceof DomainError) {
    return { error: `Invalid amount or reference. Usage: ${usage}` };
  }
  throw error;
}
