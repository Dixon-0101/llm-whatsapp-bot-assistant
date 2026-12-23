/** Límites de los avisos programados (configurables por comercio). */
export interface ReminderPolicy {
  // Solo se escribe dentro de este horario local ("07:00"–"21:00"): ni de madrugada ni de noche.
  readonly earliest: string;
  readonly latest: string;
  readonly maxDaysAhead: number;
  // Por chat, para que nadie llene la agenda.
  readonly maxPendingPerChat: number;
}
