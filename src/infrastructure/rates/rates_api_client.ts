import { ExchangeRateUnavailable } from "../../application/errors/exchange_rate_unavailable.js";
import type { DatedBolivarRate } from "../../application/ports/dated_bolivar_rate.js";
import type { ExchangeRates } from "../../application/ports/exchange_rates.js";
import { BolivarRate } from "../../domain/bolivar_rate.js";
import { Currency } from "../../domain/currency.js";

const NOT_FOUND = 404;

export interface RatesApiSettings {
  // URL base de la API de tasas (p. ej. http://rates-api:8000 por la red de Docker).
  readonly baseUrl: string;
  readonly token: string;
  readonly timeoutMs: number;
}

interface ConvertResponse {
  readonly rate: string;
  readonly effective_date: string;
}

const ONE_UNIT = "1";

/**
 * Cliente de rates_api: pide cuántos bolívares vale 1 unidad (`GET /v1/convert?amount=1&to=VES`), con la tasa
 * vigente según la fecha valor. La API da la tasa completa; el redondeo a dos decimales es regla del bot.
 */
export class RatesApiClient implements ExchangeRates {
  constructor(
    private readonly settings: RatesApiSettings,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async bolivarRate(currency: Currency, on?: string): Promise<DatedBolivarRate> {
    const body = await this.get(currency, on);
    // Una API vieja ignora `date` y da la tasa vigente hoy: una fecha valor posterior al día pedido no sirve para ese
    // día (un pago del 13 no se convierte con la tasa del 20). Mejor no convertir que convertir mal.
    if (on && body.effective_date > on) {
      throw new ExchangeRateUnavailable(`no rate for ${currency} on ${on} (the API answered ${body.effective_date})`);
    }
    return { rate: BolivarRate.fromText(currency, body.rate), valueDate: body.effective_date };
  }

  private async get(currency: Currency, on: string | undefined): Promise<ConvertResponse> {
    const query = new URLSearchParams({ amount: ONE_UNIT, from: currency, to: Currency.VES });
    if (on) {
      query.set("date", on);
    }
    const response = await this.request(`${this.settings.baseUrl.replace(/\/+$/, "")}/v1/convert?${query}`);
    if (response.status === NOT_FOUND) {
      throw new ExchangeRateUnavailable(`no current rate for ${currency} -> ${Currency.VES}`);
    }
    if (!response.ok) {
      throw new ExchangeRateUnavailable(`rates API responded with status ${response.status}`);
    }
    return (await response.json()) as ConvertResponse;
  }

  // El token va en un encabezado; los errores de red se resumen para que nada sensible llegue a los logs.
  private async request(url: string): Promise<Response> {
    try {
      return await this.fetchFn(url, {
        headers: { Authorization: `Bearer ${this.settings.token}` },
        signal: AbortSignal.timeout(this.settings.timeoutMs),
      });
    } catch (error) {
      const kind = error instanceof Error ? error.name : "UnknownError";
      throw new ExchangeRateUnavailable(`rates API request failed (${kind})`);
    }
  }
}
