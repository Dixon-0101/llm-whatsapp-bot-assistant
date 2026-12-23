import { DebtStatement } from "../../domain/debt_statement.js";
import type { DebtTextFormatter } from "../debt/debt_text_formatter.js";
import type { LedgerRepository } from "../ports/ledger_repository.js";
import type { CommandInput } from "./command_input.js";
import type { CustomerFinder } from "./customer_finder.js";
import type { OwnerCommand } from "./owner_command.js";

/** "deuda Maria": muestra a la dueña el saldo de un cliente. */
export class ShowDebtCommand implements OwnerCommand {
  constructor(
    readonly usage: string,
    private readonly finder: CustomerFinder,
    private readonly ledger: LedgerRepository,
    private readonly debtTexts: DebtTextFormatter,
  ) {}

  async execute({ args }: CommandInput): Promise<string> {
    const customer = await this.finder.byNickname(args[0]);
    const statement = DebtStatement.fromEntries(await this.ledger.entriesFor(customer.id));
    return this.debtTexts.ownerBalance(customer, statement);
  }
}
