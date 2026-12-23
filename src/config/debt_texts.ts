import type { DebtTexts } from "../application/debt/debt_texts.js";

/** Mensajes de saldo, en la voz de la asistente. Marcadores: {name} {business} {assistant} {balances} {date} {amount}. */
export const DEBT_TEXTS: DebtTexts = {
  customerIntro:
    "¡Hola, {name}! 👋 Soy {assistant}, asistente de {business}. Desde este número te voy a atender los pedidos y los pagos, y aquí verás siempre tu saldo actualizado. ¡Guárdame en tus contactos! 😊",
  customerDebt: "🧾 *Tu saldo con {business}*\n{balances}\n\n_Actualizado el {date}_",
  customerBalanceLine: "• {amount}",
  customerCreditLine: "• {amount} a tu favor",
  customerSettled: "✅ ¡Listo, {name}! Tu saldo con {business} quedó en cero. ¡Muchas gracias! 🙌",
  ownerBalance: "{name} debe: {balances}",
  ownerSettled: "{name} está al día ✅",
  ownerBalanceSeparator: " · ",
  ownerCreditSuffix: " a su favor",
};
