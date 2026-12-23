import { describe, expect, it } from "vitest";
import type { AgentTool } from "../../src/application/agent/agent_tool.js";
import { ConvertCurrencyTool } from "../../src/application/agent/tools/convert_currency_tool.js";
import { CurrencyConverter } from "../../src/application/rates/currency_converter.js";
import { MoneyFormatter } from "../../src/application/debt/money_formatter.js";
import { ExchangeRateUnavailable } from "../../src/application/errors/exchange_rate_unavailable.js";
import { TOOL_DEFINITIONS } from "../../src/config/assistant_tools.js";
import { CURRENCY_NAMES, CURRENCY_SYMBOLS, DISPLAY_LOCALE } from "../../src/config/currencies.js";
import { FixedExchangeRates } from "../fakes/fixed_exchange_rates.js";
import { makeIncomingMessage } from "../support/make_incoming_message.js";

// Se usa a través de la interfaz, como la usa el bot (ToolBox → AgentTool).
function tool(rates = new FixedExchangeRates()): AgentTool {
  return new ConvertCurrencyTool(TOOL_DEFINITIONS.convertCurrency, {
    converter: new CurrencyConverter(rates),
    money: new MoneyFormatter(CURRENCY_SYMBOLS, DISPLAY_LOCALE),
    currencyNames: CURRENCY_NAMES,
  });
}
const context = { message: makeIncomingMessage("¿cuánto es en bs?"), nextOperationId: () => "op" };

describe("ConvertCurrencyTool", () => {
  it("gives the converted amount already written, the rate and the BCV value date", async () => {
    const result = await tool().execute({ amount: "8", from: "USD", to: "VES" }, context);

    expect(result).toEqual({
      amount: "8,00 dólares",
      converted: "7.350,16 bolívares",
      rate: "1 USD = 918,77 Bs",
      rate_source: "BCV (tasa oficial)",
      value_date: "2026-11-20",
    });
  });

  it("accepts lowercase codes and a decimal comma", async () => {
    const rates = new FixedExchangeRates();
    await tool(rates).execute({ amount: "8,50", from: "usd", to: "ves" }, context);
    expect(rates.requests[0].currency).toBe("USD");
  });

  it.each([
    [{ amount: "8", from: "USD", to: "COP" }, /USD, VES or EUR/],
    [{ amount: "ocho", from: "USD", to: "VES" }, /positive number/],
  ])("explains invalid input to the model", async (args, message) => {
    const result = await tool().execute(args, context);
    expect(String(result.error)).toMatch(message);
  });

  it("tells the model not to estimate when the rate is unavailable", async () => {
    const result = await tool(new FixedExchangeRates(new ExchangeRateUnavailable("down"))).execute(
      { amount: "8", from: "USD", to: "VES" }, context,
    );
    expect(String(result.error)).toContain("never estimate a rate");
  });

  it("changes nothing, so it is safe for customers", () => {
    expect(tool().changesData).toBe(false);
  });
});
