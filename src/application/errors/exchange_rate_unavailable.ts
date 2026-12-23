/** No se pudo obtener la tasa (API caída, sin configurar, par sin tasa). Sin tokens ni URLs con secretos. */
export class ExchangeRateUnavailable extends Error {
  constructor(reason: string) {
    super(`Exchange rate unavailable: ${reason}`);
    this.name = new.target.name;
  }
}
