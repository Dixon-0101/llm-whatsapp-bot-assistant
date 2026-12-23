import { describe, expect, it, vi } from "vitest";
import { ExchangeRateUnavailable } from "../../src/application/errors/exchange_rate_unavailable.js";
import { Currency } from "../../src/domain/currency.js";
import { RatesApiClient } from "../../src/infrastructure/rates/rates_api_client.js";

const SETTINGS = { baseUrl: "http://rates-api:8000/", token: "TEST-TOKEN-123", timeoutMs: 5000 };

function client(response: Response | Error) {
  const fetchFn = vi.fn(async () => {
    if (response instanceof Error) {
      throw response;
    }
    return response;
  });
  return { rates: new RatesApiClient(SETTINGS, fetchFn as unknown as typeof fetch), fetchFn };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("RatesApiClient", () => {
  it("asks how many bolívares 1 unit is worth, with the token, and rounds the rate (rule of 5)", async () => {
    const { rates, fetchFn } = client(json({ converted: "918.77", rate: "918.7662000000000000", effective_date: "2026-11-20" }));

    const result = await rates.bolivarRate(Currency.USD);

    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://rates-api:8000/v1/convert?amount=1&from=USD&to=VES");
    expect(init.headers).toEqual({ Authorization: "Bearer TEST-TOKEN-123" });
    expect(result.rate.toText()).toBe("918.77");
    expect(result.valueDate).toBe("2026-11-20");
  });

  it("asks for the rate in force on a given day", async () => {
    const { rates, fetchFn } = client(json({ converted: "1", rate: "916", effective_date: "2026-11-19" }));
    await rates.bolivarRate(Currency.EUR, "2026-11-19");
    expect((fetchFn.mock.calls[0] as unknown as [string])[0]).toBe(
      "http://rates-api:8000/v1/convert?amount=1&from=EUR&to=VES&date=2026-11-19",
    );
  });

  it("refuses a rate from after the requested day (an API that ignores the date) instead of converting wrong", async () => {
    const { rates } = client(json({ converted: "1", rate: "1009.07", effective_date: "2026-11-20" }));

    await expect(rates.bolivarRate(Currency.EUR, "2026-11-13")).rejects.toThrow(ExchangeRateUnavailable);
  });

  it.each([
    [json({ detail: "No current rate" }, 404), /no current rate/],
    [json({ detail: "Unauthorized" }, 401), /status 401/],
  ])("turns API errors into ExchangeRateUnavailable", async (response, message) => {
    const { rates } = client(response);
    await expect(rates.bolivarRate(Currency.USD)).rejects.toThrow(message);
  });

  it("never exposes the token when the request fails", async () => {
    const { rates } = client(new TypeError("fetch failed with Bearer TEST-TOKEN-123"));

    const error = await rates.bolivarRate(Currency.USD).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ExchangeRateUnavailable);
    expect((error as Error).message).not.toContain("TEST-TOKEN-123");
  });
});
