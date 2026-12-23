import { describe, expect, it } from "vitest";
import { AppConfig } from "../../src/config/app_config.js";

const REQUIRED = { BUSINESS_ID: "ana", BUSINESS_NAME: "Tienda Demo", DATABASE_URL: "postgres://localhost/test" };
import { InvalidConfig } from "../../src/config/invalid_config.js";

describe("AppConfig", () => {
  it("uses defaults when the environment is empty", () => {
    expect(AppConfig.fromEnv(REQUIRED).props).toEqual({
      businessId: "ana",
      businessName: "Tienda Demo",
      assistantName: "Ana",
      ownerName: "Tienda Demo",
      owners: [],
      countryCode: "58",
      defaultCurrency: "USD",
      timezone: "America/Caracas",
      databaseUrl: "postgres://localhost/test",
      databasePoolSize: 3,
      migrationsDir: "migrations",
      pinRenewAfterDays: 25,
      pinRenewalCheckMinutes: 60,
      lineMigrationBatch: 10,
      authDir: "auth",
      mediaDir: "media",
      logLevel: "info",
      baileysLogLevel: "warn",
      replyDelayMs: 1500,
      messageBatch: { quietMs: 4000, maxWaitMs: 20_000 },
      replyQuoteMode: "auto",
      reconnectBaseDelayMs: 3000,
      reconnectMaxDelayMs: 300_000,
      maxReconnectAttempts: 10,
      telegram: null,
      ai: null,
      speech: null,
      voiceNoteMaxSeconds: 120,
      ratesApi: null,
      lowStockThreshold: 3,
    });
  });

  it("reads values from the environment", () => {
    const config = AppConfig.fromEnv({ ...REQUIRED, AUTH_DIR: "session", LOG_LEVEL: "debug", REPLY_DELAY_MS: "0" });
    expect(config.props.authDir).toBe("session");
    expect(config.props.logLevel).toBe("debug");
    expect(config.props.replyDelayMs).toBe(0);
  });

  it("rejects an unknown log level", () => {
    expect(() => AppConfig.fromEnv({ ...REQUIRED, LOG_LEVEL: "verbose" })).toThrow(InvalidConfig);
  });

  it.each(["-1", "1.5", "abc"])("rejects %s as a delay", (value) => {
    expect(() => AppConfig.fromEnv({ ...REQUIRED, REPLY_DELAY_MS: value })).toThrow(InvalidConfig);
  });

  it("reads Telegram settings when both values are present", () => {
    const config = AppConfig.fromEnv({ ...REQUIRED, TELEGRAM_BOT_TOKEN: "token", TELEGRAM_CHAT_ID: "42" });
    expect(config.props.telegram).toEqual({ botToken: "token", chatId: "42" });
  });

  it.each([{ TELEGRAM_BOT_TOKEN: "token" }, { TELEGRAM_CHAT_ID: "42" }])(
    "rejects half-configured Telegram settings",
    (env) => {
      expect(() => AppConfig.fromEnv({ ...REQUIRED, ...env })).toThrow(InvalidConfig);
    },
  );

  it("turns the assistant AI on with LLM and its model", () => {
    const config = AppConfig.fromEnv({ ...REQUIRED, LLM_BASE_URL: "http://127.0.0.1:20128/v1/", LLM_API_KEY: "o-key", AI_HISTORY_MESSAGES: "10" });
    expect(config.props.ai).toEqual({
      baseUrl: "http://127.0.0.1:20128/v1",
      apiKey: "o-key",
      model: "auto",
      timeoutMs: 30_000,
      retryAttempts: 4,
      historyMessages: 10,
      historyHours: 24,
      forwardCooldownMinutes: 10,
    });
  });

  it("has no AI without LLM_BASE_URL and accepts a router without a key", () => {
    expect(AppConfig.fromEnv(REQUIRED).props.ai).toBeNull();
    expect(AppConfig.fromEnv({ ...REQUIRED, LLM_BASE_URL: "http://omni:20128/v1" }).props.ai)
      .toMatchObject({ baseUrl: "http://omni:20128/v1", apiKey: null, model: "auto" });
  });

  it("reads optional names for the owners: Nombre:teléfono", () => {
    const config = AppConfig.fromEnv({ ...REQUIRED, OWNER_PHONES: "Ana:0412-123.45.67, 0424-9998877, Luis : +58 412 5550303" });
    expect(config.props.owners.map((owner) => [owner.name, owner.phone.digits])).toEqual([
      ["Ana", "584121234567"],
      [null, "584249998877"],
      ["Luis", "584125550303"],
    ]);
  });

  it("turns voice note transcription on only when ASSEMBLYAI_API_KEY is set", () => {
    const config = AppConfig.fromEnv({ ...REQUIRED, ASSEMBLYAI_API_KEY: "key" });
    expect(config.props.speech).toEqual({ apiKey: "key", language: "es", timeoutMs: 60_000 });
  });

  it("reads the rates API when URL and token are set", () => {
    const config = AppConfig.fromEnv({ ...REQUIRED, RATES_API_URL: "http://rates-api:8000", RATES_API_TOKEN: "t" });
    expect(config.props.ratesApi).toEqual({ baseUrl: "http://rates-api:8000", token: "t", timeoutMs: 10_000 });
  });

  it("lowercases the business id so it always matches the same rows", () => {
    expect(AppConfig.fromEnv({ ...REQUIRED, BUSINESS_ID: "Ana" }).props.businessId).toBe("ana");
  });

  it("normalizes the owner phones", () => {
    const config = AppConfig.fromEnv({ ...REQUIRED, OWNER_PHONES: "0412-123.45.67, +58 424 9998877" });
    expect(config.props.owners.map((owner) => owner.phone.digits)).toEqual(["584121234567", "584249998877"]);
  });

  it.each([
    [{ BUSINESS_ID: "" }],
    [{ BUSINESS_ID: "Con Espacios" }],
    [{ DATABASE_URL: "" }],
    [{ OWNER_PHONES: "123" }],
    [{ DEFAULT_CURRENCY: "COP" }],
    [{ TIMEZONE: "Marte/Olympus" }],
    [{ PIN_RENEW_AFTER_DAYS: "0" }],
    [{ REPLY_QUOTE_MODE: "sometimes" }],
    [{ VOICE_NOTE_MAX_SECONDS: "121" }],
    [{ RATES_API_URL: "http://rates-api:8000" }],
    [{ RATES_API_URL: "rates-api:8000", RATES_API_TOKEN: "t" }],
  ])("rejects invalid settings %o", (override) => {
    expect(() => AppConfig.fromEnv({ ...REQUIRED, ...override })).toThrow(InvalidConfig);
  });
});
