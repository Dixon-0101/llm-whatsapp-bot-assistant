/**
 * Plantillas de los mensajes de deuda. Los textos viven en `config/`; aquí solo el contrato.
 * Marcadores: {name} {business} {balances} {date} {amount}.
 */
export interface DebtTexts {
  // Al cliente
  readonly customerIntro: string;
  readonly customerDebt: string;
  readonly customerSettled: string;
  readonly customerBalanceLine: string;
  readonly customerCreditLine: string;
  // A la dueña
  readonly ownerBalance: string;
  readonly ownerSettled: string;
  readonly ownerBalanceSeparator: string;
  readonly ownerCreditSuffix: string;
}
