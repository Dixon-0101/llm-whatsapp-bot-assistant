import type { ReminderPolicy } from "../application/reminders/reminder_policy.js";
import type { ReminderTexts } from "../application/reminders/reminder_texts.js";

/** Avisos programados: horario en que se puede escribir (hora local del comercio) y límites. */
export const REMINDER_POLICY: ReminderPolicy = {
  earliest: "07:00",
  latest: "21:00",
  maxDaysAhead: 60,
  maxPendingPerChat: 3,
};

// Cada cuánto se revisa si hay avisos por enviar («dentro de 5 minutos» debe llegar a tiempo).
export const REMINDER_CHECK_SECONDS = 30;

export const REMINDER_TEXTS: ReminderTexts = {
  morning: "¡Buenos días{name}! ☀️",
  afternoon: "¡Buenas tardes{name}! 👋",
  evening: "¡Buenas noches{name}! 🌙",
  askedByCustomer: "Como me pediste, te escribo para recordarte: {topic}.",
  fromOwner: "Te escribo de parte de {owner} para recordarte: {topic}.",
  toOwner: "Me pediste que te recordara: {topic}.",
  debt: "🧾 Tu saldo hoy:\n{balances}",
  debtLine: "• {amount} (son {bolivares} a la tasa BCV de hoy)",
  debtLineWithoutRate: "• {amount}",
};
