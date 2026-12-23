import type { Currency } from "../../../domain/currency.js";
import { DomainError } from "../../../domain/domain_error.js";
import { Money } from "../../../domain/money.js";
import type { MoneyFormatter } from "../../debt/money_formatter.js";
import { describeError } from "../../errors/describe_error.js";
import { ExchangeRateUnavailable } from "../../errors/exchange_rate_unavailable.js";
import type { CurrencyConversion } from "../../ports/currency_conversion.js";
import type { CurrencyConverter } from "../../rates/currency_converter.js";
import type { AgentTool, ToolResult } from "../agent_tool.js";
import type { ToolDefinition } from "../tool_definition.js";
import { textArg } from "./command_tool.js";

export interface ConvertCurrencyDeps {
  readonly converter: CurrencyConverter;
  readonly money: MoneyFormatter;
  readonly currencyNames: Readonly<Record<Currency, string>>;
}

/**
 * Convierte entre dólares, bolívares y euros con la tasa oficial del BCV vigente (dos decimales, regla del 5). Solo consulta: sirve igual
 * para la dueña y para los clientes. Devuelve los montos ya escritos ("7.350,13 bolívares") y la fecha valor,
 * para que el modelo nunca haga la cuenta ni invente una tasa.
 */
export class ConvertCurrencyTool implements AgentTool {
  readonly changesData = false;

  constructor(
    readonly definition: ToolDefinition,
    private readonly deps: ConvertCurrencyDeps,
  ) {}

  async execute(args: Readonly<Record<string, unknown>>): Promise<ToolResult> {
    const from = this.currency(textArg(args, "from"));
    const to = this.currency(textArg(args, "to"));
    if (!from || !to) {
      return { error: "from and to must be USD, VES or EUR" };
    }
    try {
      return this.describe(await this.deps.converter.convert(Money.parsePositive(textArg(args, "amount"), from), to));
    } catch (error) {
      if (error instanceof DomainError) {
        return { error: "amount must be a positive number, e.g. 8 or 8,50" };
      }
      if (error instanceof ExchangeRateUnavailable) {
        return { error: "The official rate is not available right now. Say so; never estimate a rate." };
      }
      throw new ExchangeRateUnavailable(describeError(error));
    }
  }

  private describe(conversion: CurrencyConversion): ToolResult {
    const names = this.deps.currencyNames;
    return {
      amount: `${this.deps.money.formatNumber(conversion.amount)} ${names[conversion.amount.currency]}`,
      converted: `${this.deps.money.formatNumber(conversion.converted)} ${names[conversion.converted.currency]}`,
      rate: this.deps.money.formatBolivarRates(conversion.rates),
      rate_source: "BCV (tasa oficial)",
      value_date: conversion.valueDate,
    };
  }

  private currency(code: string): Currency | null {
    const upper = code.toUpperCase();
    return upper in this.deps.currencyNames ? (upper as Currency) : null;
  }
}
