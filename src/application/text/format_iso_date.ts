/** "2026-11-20" → "20/11/2026" (sin pasar por zonas horarias: es una fecha, no un instante). */
export function formatIsoDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}
