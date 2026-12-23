/**
 * Plantillas de las respuestas a la dueña. Los textos viven en `config/`; aquí solo el contrato.
 * Marcadores habituales: {name} {phone} {nickname} {balance} {totals} {lines} {usage}.
 */
export interface OwnerTexts {
  readonly help: string;
  readonly invalidInput: string;
  readonly usageRegisterCustomer: string;
  readonly usageRecordSale: string;
  readonly usageRecordPayment: string;
  readonly usageShowDebt: string;
  readonly usageListDebts: string;
  readonly customerRegistered: string;
  readonly duplicateNickname: string;
  readonly duplicatePhone: string;
  readonly phoneWithoutWhatsApp: string;
  readonly unknownCustomer: string;
  readonly saleRecorded: string;
  readonly paymentRecorded: string;
  readonly paymentRecordedConverted: string;
  readonly usageReversePayment: string;
  readonly paymentNotFound: string;
  readonly paymentAlreadyReversed: string;
  readonly paymentReversed: string;
  readonly paymentReversedAndRestored: string;
  readonly usageRestorePayment: string;
  readonly paymentNotReversed: string;
  readonly paymentAlreadyRestored: string;
  readonly paymentRestored: string;
  readonly entryAlreadyRecorded: string;
  readonly debtsReport: string;
  readonly debtsReportLine: string;
  readonly noDebts: string;
}
