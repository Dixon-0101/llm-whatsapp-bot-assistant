import type { CustomerRepository } from "../../ports/customer_repository.js";
import type { AgentTool, ToolResult } from "../agent_tool.js";
import type { ToolDefinition } from "../tool_definition.js";

const VISIBLE_DIGITS = 4;

/** Lista de clientes (apodo y últimos dígitos), para que el modelo encuentre a quién se refiere la dueña. */
export class ListCustomersTool implements AgentTool {
  readonly changesData = false;

  constructor(
    readonly definition: ToolDefinition,
    private readonly customers: CustomerRepository,
  ) {}

  async execute(): Promise<ToolResult> {
    const customers = await this.customers.listAll();
    return {
      customers: customers.map((customer) => ({
        nickname: customer.nickname.value,
        phone_ends_with: customer.phone.digits.slice(-VISIBLE_DIGITS),
      })),
    };
  }
}
