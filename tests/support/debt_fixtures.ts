import { DebtTextFormatter } from "../../src/application/debt/debt_text_formatter.js";
import { MoneyFormatter } from "../../src/application/debt/money_formatter.js";
import { CURRENCY_SYMBOLS, DISPLAY_LOCALE } from "../../src/config/currencies.js";
import { DEBT_TEXTS } from "../../src/config/debt_texts.js";
import { Customer } from "../../src/domain/customer.js";
import { Nickname } from "../../src/domain/nickname.js";
import { PhoneNumber } from "../../src/domain/phone_number.js";

export const BUSINESS = "Tienda Demo";
export const ASSISTANT = "Ana";

/** Formateador con los textos reales de configuración y fecha fija en Caracas. */
export function makeDebtTexts(): DebtTextFormatter {
  return new DebtTextFormatter({
    texts: DEBT_TEXTS,
    money: new MoneyFormatter(CURRENCY_SYMBOLS, DISPLAY_LOCALE),
    businessName: BUSINESS,
    assistantName: ASSISTANT,
    dates: new Intl.DateTimeFormat(DISPLAY_LOCALE, { timeZone: "America/Caracas", dateStyle: "short" }),
  });
}

export function makeCustomer(nickname = "Maria", phoneDigits = "584241112233", id = "customer-1"): Customer {
  return new Customer({
    id,
    nickname: Nickname.from(nickname),
    phone: PhoneNumber.fromInternational(phoneDigits),
    introducedLine: null,
  });
}
