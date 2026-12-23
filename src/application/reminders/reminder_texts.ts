/** Textos de los avisos programados. Viven en `config/`. */
export interface ReminderTexts {
  // Marcador {name} (", Maria" o vacío). Por hora local: antes de 12, antes de 19, después.
  readonly morning: string;
  readonly afternoon: string;
  readonly evening: string;
  // Marcadores {topic} {owner}.
  readonly askedByCustomer: string;
  readonly fromOwner: string;
  readonly toOwner: string;
  // Marcador {balances}.
  readonly debt: string;
  // Marcadores {amount} {bolivares}.
  readonly debtLine: string;
  readonly debtLineWithoutRate: string;
}
