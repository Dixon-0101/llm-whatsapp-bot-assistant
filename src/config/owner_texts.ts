import type { ConfirmPaymentsTexts } from "../application/commands/confirm_payments_command.js";
import type { OwnerTexts } from "../application/commands/owner_texts.js";
import type { PendingPaymentsTexts } from "../application/commands/pending_payments_command.js";
import { PaymentEvidence } from "../domain/payment_evidence.js";

/** Respuestas a la dueña, en la voz de su asistente. Marcadores: {name} {phone} {nickname} {balance} {totals} {lines} {usage}. */
export const OWNER_TEXTS: OwnerTexts = {
  help: [
    "Esto es lo que puedo anotarte 📝:",
    "• *cliente* 0412-1234567 Maria → registro a un cliente nuevo",
    "• *venta* Maria 15 → le anoto una venta (puedes poner usd, bs o eur, y una descripción)",
    "• *abono* Maria 400 bs → le anoto un abono (si debe en dólares, lo paso a la tasa BCV del día)",
    "• *anular* 000444555666 → anulo un pago que no llegó (por su referencia)",
    "• *restaurar* 000444555666 → deshago una anulación hecha por error",
    "• *pendientes* → los pagos que avisaron los clientes y no has confirmado",
    "• *confirmar* 3816 → confirmo que te llegó ese pago (o *confirmar todos*)",
    "• *deuda* Maria → te digo cuánto debe",
    "• *deudas* → te digo cuánto tienes en la calle",
    "",
    "Si un cliente me dice que pagó, se lo anoto de una vez y te aviso: confírmalo cuando lo veas en tu banco o anúlalo si no llegó.",
    "A cada cliente le dejo fijado su saldo en el chat y se lo actualizo con cada venta o abono 📌",
  ].join("\n"),
  invalidInput: "Uy, no te entendí bien 😅. Se escribe así:\n{usage}",
  usageRegisterCustomer: "cliente 0412-1234567 Maria (el apodo, en una sola palabra)",
  usageRecordSale: "venta Maria 15 usd productos (la moneda y la descripción son opcionales)",
  usageRecordPayment: "abono Maria 10 bs (la moneda es opcional)",
  usageShowDebt: "deuda Maria",
  usageListDebts: "deudas",
  customerRegistered: "Listo, ya tengo a *{name}* ({phone}) ✅",
  duplicateNickname: "Ya tengo a alguien que se llama *{name}* 🤔. Usa otro apodo, por ejemplo con la inicial del apellido.",
  duplicatePhone: "Ese número ya lo tengo registrado con otro apodo 🤔.",
  phoneWithoutWhatsApp: "El número {phone} no tiene WhatsApp, revísalo por fa 🙏",
  unknownCustomer: "No conozco a *{nickname}* 🤔. Regístramelo primero: cliente 0412-1234567 {nickname}",
  saleRecorded: "Anotado ✅ {balance}",
  paymentRecorded: "Abono anotado ✅ {balance}",
  paymentRecordedConverted: "Abono anotado ✅ {paid} = {recorded} (tasa BCV {rate}, del {date}). {balance}",
  usageReversePayment: "anular 000444555666 (la referencia del pago)",
  paymentNotFound: "No encontré ningún pago con la referencia {reference} 🤔",
  paymentAlreadyReversed: "El pago {reference} ya estaba anulado 👌",
  paymentReversed: "Listo, anulé el pago {reference} de {name} ({amount}) ✅ {balance}",
  paymentReversedAndRestored: "El pago {reference} ya se anuló y se restauró una vez 🤔. Para corregirlo ahora, anótale una venta por ese monto.",
  usageRestorePayment: "restaurar 000444555666 (la referencia del pago anulado)",
  paymentNotReversed: "El pago {reference} no está anulado: no hay nada que restaurar 👌",
  paymentAlreadyRestored: "El pago {reference} ya estaba restaurado 👌",
  paymentRestored: "Listo, restauré el pago {reference} de {name} ({amount}): vuelve a contar ✅ {balance}",
  entryAlreadyRecorded: "Eso ya lo había anotado 👌",
  debtsReport: "📊 *Tienes en la calle:* {totals}\n\n{lines}",
  debtsReportLine: "• {name}: {balance}",
  noDebts: "Nadie te debe nada ahora mismo 🎉",
};

/** "pendientes": pagos anotados por clientes que la dueña no ha revisado. */
export const PENDING_PAYMENTS_TEXTS: PendingPaymentsTexts = {
  usage: "pendientes",
  none: "No tienes pagos por confirmar 👌",
  report: "🔎 *Pagos por confirmar* (revisa si te llegaron):\n{lines}\n\nDime «confirma 3816» (o «confirma todos») y «anula el pago 3816» los que no llegaron.",
  line: "• {name}: {amount} · ref {reference} · {evidence}",
  evidence: { [PaymentEvidence.RECEIPT]: "con comprobante", [PaymentEvidence.CUSTOMER_WORD]: "sin comprobante" },
};

/** "confirmar": la dueña dice qué pagos le llegaron. */
export const CONFIRM_PAYMENTS_TEXTS: ConfirmPaymentsTexts = {
  usage: "confirmar 000444555666 (una o varias referencias, o sus últimos 4 dígitos; o «confirmar todos»)",
  nothingPending: "No tienes pagos por confirmar 👌",
  confirmed: "{lines}",
  line: "✅ Confirmado: {reference} de {name} ({amount})",
  notPending: "🤔 No tengo por confirmar ningún pago con la referencia {reference} (revisa con *pendientes*)",
  ambiguous: "🤔 Hay varios pagos por confirmar que terminan en {reference}: dime la referencia completa",
};
