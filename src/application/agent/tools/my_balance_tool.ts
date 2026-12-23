import { Currency } from "../../../domain/currency.js";
import { DebtStatement } from "../../../domain/debt_statement.js";
import { Money } from "../../../domain/money.js";
import type { MoneyFormatter } from "../../debt/money_formatter.js";
import { ExchangeRateUnavailable } from "../../errors/exchange_rate_unavailable.js";
import type { CurrencyConverter } from "../../rates/currency_converter.js";
import type { CustomerRepository } from "../../ports/customer_repository.js";
import type { LedgerRepository } from "../../ports/ledger_repository.js";
import type { AgentTool, ToolResult } from "../agent_tool.js";
import type { ToolContext } from "../tool_context.js";
import type { ToolDefinition } from "../tool_definition.js";

/**
 * Saldo de QUIEN escribe. No recibe parámetros a propósito: el cliente se identifica por su teléfono,
 * así nadie puede pedir el saldo de otra persona. La moneda va con su nombre ("dólares"): con solo el
 * símbolo "$" el modelo llegó a decir "pesos". Cada saldo en otra moneda trae ya su equivalente en bolívares
 * (tasa BCV, regla del 5): pidiéndole al modelo encadenar saldo → conversión, una vez convirtió $ 0,82 en lugar
 * de $ 5,82 y el cliente habría pagado de menos.
 */
export class MyBalanceTool implements AgentTool {
  readonly changesData = false;

  constructor(
    readonly definition: ToolDefinition,
    private readonly customers: CustomerRepository,
    private readonly ledger: LedgerRepository,
    private readonly money: MoneyFormatter,
    private readonly currencyNames: Readonly<Record<Currency, string>>,
    private readonly converter: CurrencyConverter,
  ) {}

  async execute(_args: Readonly<Record<string, unknown>>, context: ToolContext): Promise<ToolResult> {
    const phone = context.message.senderPhone;
    const customer = phone ? await this.customers.findByPhone(phone) : null;
    if (!customer) {
      return { registered: false };
    }
    const statement = DebtStatement.fromEntries(await this.ledger.entriesFor(customer.id));
    // «Debe» y «a favor» por separado y con esas palabras: con un solo «balances» el modelo leyó la deuda como dinero
    // disponible («tu saldo de 2,75 € te alcanza para un producto»).
    const balances = statement.nonZeroBalances;
    return {
      registered: true,
      name: customer.nickname.value,
      is_settled: statement.isSettled,
      owes: await Promise.all(balances.filter((money) => money.minorUnits > 0).map((money) => this.describe(money))),
      credit_in_their_favor: await Promise.all(balances.filter((money) => money.minorUnits < 0)
        .map((money) => this.describe(Money.fromMinorUnits(-money.minorUnits, money.currency)))),
      meaning: "`owes` is DEBT the customer must pay to the business, never money they can spend. " +
        "`credit_in_their_favor` is money they paid in excess and can use for purchases.",
    };
  }

  private async describe(money: Money): Promise<ToolResult> {
    return {
      amount: this.money.formatNumber(money),
      currency: this.currencyNames[money.currency],
      ...(await this.inBolivares(money)),
    };
  }

  // Lo que debe pagar en bolívares HOY (Pago Móvil). Si la tasa no está disponible, se dice en vez de inventar.
  private async inBolivares(money: Money): Promise<ToolResult> {
    if (money.currency === Currency.VES || money.minorUnits <= 0) {
      return {};
    }
    try {
      const conversion = await this.converter.convert(money, Currency.VES);
      return {
        in_bolivares: `${this.money.formatNumber(conversion.converted)} ${this.currencyNames[Currency.VES]}`,
        bcv_rate: this.money.formatBolivarRates(conversion.rates),
        rate_value_date: conversion.valueDate,
      };
    } catch (error) {
      if (!(error instanceof ExchangeRateUnavailable)) {
        throw error;
      }
      return { in_bolivares: null, note: "BCV rate not available now; do not estimate it" };
    }
  }
}
