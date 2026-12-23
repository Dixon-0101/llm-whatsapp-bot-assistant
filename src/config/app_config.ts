import { QuoteMode } from "../application/reply/quote_mode.js";
import { Currency } from "../domain/currency.js";
import { DomainError } from "../domain/domain_error.js";
import { PhoneNumber } from "../domain/phone_number.js";
import type { OwnerEntry } from "../application/ports/owner_entry.js";
import { EnvReader } from "./env_reader.js";
import { InvalidConfig } from "./invalid_config.js";

const LOG_LEVELS = ["trace", "debug", "info", "warn", "error", "fatal", "silent"] as const;
const BUSINESS_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{1,39}$/;
const DEFAULTS: Readonly<Record<string, string>> = {
  ASSISTANT_NAME: "Ana",
  // «auto»: LLM elige proveedor y modelo.
  LLM_MODEL: "auto",
  AI_TIMEOUT_MS: "30000",
  AI_RETRY_ATTEMPTS: "4",
  AI_HISTORY_MESSAGES: "20",
  AI_HISTORY_HOURS: "24",
  FORWARD_COOLDOWN_MINUTES: "10",
  TRANSCRIPTION_LANGUAGE: "es",
  TRANSCRIPTION_TIMEOUT_MS: "60000",
  VOICE_NOTE_MAX_SECONDS: "120",
  RATES_API_TIMEOUT_MS: "10000",
  LOW_STOCK_THRESHOLD: "3",
  AUTH_DIR: "auth",
  MEDIA_DIR: "media",
  LOG_LEVEL: "info",
  BAILEYS_LOG_LEVEL: "warn",
  REPLY_DELAY_MS: "1500",
  // Mensajes seguidos de un chat se responden juntos: tras este silencio, o a lo sumo este tope desde el primero.
  MESSAGE_BATCH_QUIET_MS: "4000",
  MESSAGE_BATCH_MAX_WAIT_MS: "20000",
  REPLY_QUOTE_MODE: QuoteMode.AUTO,
  RECONNECT_BASE_DELAY_MS: "3000",
  RECONNECT_MAX_DELAY_MS: "300000",
  MAX_RECONNECT_ATTEMPTS: "10",
  COUNTRY_CODE: "58",
  DEFAULT_CURRENCY: Currency.USD,
  TIMEZONE: "America/Caracas",
  DATABASE_POOL_SIZE: "3",
  MIGRATIONS_DIR: "migrations",
  PIN_RENEW_AFTER_DAYS: "25",
  PIN_RENEWAL_CHECK_MINUTES: "60",
  LINE_MIGRATION_BATCH: "10",
};

export type LogLevel = (typeof LOG_LEVELS)[number];
type Env = Readonly<Record<string, string | undefined>>;

export interface TelegramConfig {
  readonly botToken: string;
  readonly chatId: string;
}

export interface AiConfig {
  // Hasta el `/v1` de LLM (formato OpenAI). Él decide proveedor y modelo; aquí no hay lista.
  readonly baseUrl: string;
  // Vacía si el router corre sin REQUIRE_API_KEY.
  readonly apiKey: string | null;
  readonly model: string;
  readonly timeoutMs: number;
  // Intentos por llamada ante 408/429/5xx (incluye el primero). Reintentar es seguro: la llamada no tiene efectos.
  readonly retryAttempts: number;
  readonly historyMessages: number;
  readonly historyHours: number;
  readonly forwardCooldownMinutes: number;
}

export interface SpeechConfig {
  readonly apiKey: string;
  readonly language: string;
  readonly timeoutMs: number;
}

export interface RatesApiConfig {
  readonly baseUrl: string;
  readonly token: string;
  readonly timeoutMs: number;
}

// La API síncrona de AssemblyAI acepta hasta 120 s de audio.
const MAX_VOICE_NOTE_SECONDS = 120;

export interface AppConfigProps {
  // Identifica al comercio en la base compartida: minúsculas, números, "-" o "_".
  readonly businessId: string;
  readonly businessName: string;
  readonly assistantName: string;
  // Cómo la asistente llama a la dueña ("Ana").
  readonly ownerName: string;
  // Quién puede administrar: "Ana:0412-1234567, Luis:0424-7654321" (el nombre es opcional).
  readonly owners: readonly OwnerEntry[];
  readonly countryCode: string;
  readonly defaultCurrency: Currency;
  readonly timezone: string;
  readonly authDir: string;
  // Fotos y videos de productos (en Docker, un volumen).
  readonly mediaDir: string;
  readonly logLevel: LogLevel;
  readonly baileysLogLevel: LogLevel;
  readonly messageBatch: { readonly quietMs: number; readonly maxWaitMs: number };
  readonly replyDelayMs: number;
  readonly replyQuoteMode: QuoteMode;
  readonly reconnectBaseDelayMs: number;
  readonly reconnectMaxDelayMs: number;
  readonly maxReconnectAttempts: number;
  readonly databaseUrl: string;
  readonly databasePoolSize: number;
  readonly migrationsDir: string;
  readonly pinRenewAfterDays: number;
  readonly pinRenewalCheckMinutes: number;
  // Tras cambiar de número: cuántos clientes se vuelven a contactar por revisión.
  readonly lineMigrationBatch: number;
  // null: Telegram no configurado, las alertas solo quedan en los logs.
  readonly telegram: TelegramConfig | null;
  // null: sin LLM_BASE_URL la asistente funciona con comandos y respuestas fijas.
  readonly ai: AiConfig | null;
  // null: sin ASSEMBLYAI_API_KEY las notas de voz reciben "por ahora no puedo escucharlas".
  readonly speech: SpeechConfig | null;
  readonly voiceNoteMaxSeconds: number;
  // Con estas unidades o menos, un producto está en "últimas unidades" y se le avisa a la dueña.
  readonly lowStockThreshold: number;
  // null: sin RATES_API_URL la asistente dice que ahora no puede convertir monedas.
  readonly ratesApi: RatesApiConfig | null;
}

/** Configuración estática, leída del entorno una sola vez al arrancar. */
export class AppConfig {
  private constructor(readonly props: AppConfigProps) {}

  static fromEnv(env: Env): AppConfig {
    const read = new EnvReader(env, DEFAULTS);
    const countryCode = read.text("COUNTRY_CODE");
    const businessName = read.text("BUSINESS_NAME");
    return new AppConfig({
      businessId: readBusinessId(read),
      businessName,
      assistantName: read.text("ASSISTANT_NAME"),
      ownerName: read.optionalText("OWNER_NAME") ?? businessName,
      owners: readOwners(read, countryCode),
      countryCode,
      defaultCurrency: read.oneOf("DEFAULT_CURRENCY", Object.values(Currency)),
      timezone: readTimezone(read),
      authDir: read.text("AUTH_DIR"),
      mediaDir: read.text("MEDIA_DIR"),
      logLevel: read.oneOf("LOG_LEVEL", LOG_LEVELS),
      baileysLogLevel: read.oneOf("BAILEYS_LOG_LEVEL", LOG_LEVELS),
      replyDelayMs: read.nonNegativeInt("REPLY_DELAY_MS"),
      messageBatch: { quietMs: read.nonNegativeInt("MESSAGE_BATCH_QUIET_MS"), maxWaitMs: read.nonNegativeInt("MESSAGE_BATCH_MAX_WAIT_MS") },
      replyQuoteMode: read.oneOf("REPLY_QUOTE_MODE", Object.values(QuoteMode)),
      reconnectBaseDelayMs: read.nonNegativeInt("RECONNECT_BASE_DELAY_MS"),
      reconnectMaxDelayMs: read.nonNegativeInt("RECONNECT_MAX_DELAY_MS"),
      maxReconnectAttempts: read.nonNegativeInt("MAX_RECONNECT_ATTEMPTS"),
      databaseUrl: read.text("DATABASE_URL"),
      databasePoolSize: read.positiveInt("DATABASE_POOL_SIZE"),
      migrationsDir: read.text("MIGRATIONS_DIR"),
      pinRenewAfterDays: read.positiveInt("PIN_RENEW_AFTER_DAYS"),
      pinRenewalCheckMinutes: read.positiveInt("PIN_RENEWAL_CHECK_MINUTES"),
      lineMigrationBatch: read.positiveInt("LINE_MIGRATION_BATCH"),
      telegram: readTelegram(read),
      ai: readAi(read),
      speech: readSpeech(read),
      voiceNoteMaxSeconds: readVoiceNoteMaxSeconds(read),
      ratesApi: readRatesApi(read),
      lowStockThreshold: read.nonNegativeInt("LOW_STOCK_THRESHOLD"),
    });
  }
}

// Sin distinguir mayúsculas: "Ana" y "ana" deben ser el mismo comercio en la base.
function readBusinessId(read: EnvReader): string {
  const value = read.text("BUSINESS_ID").toLowerCase();
  if (!BUSINESS_ID_PATTERN.test(value)) {
    throw new InvalidConfig("BUSINESS_ID", "use 2-40 letters, digits, '-' or '_' (no spaces)");
  }
  return value;
}

const OWNER_NAME_SEPARATOR = ":";

function readOwners(read: EnvReader, countryCode: string): OwnerEntry[] {
  try {
    return read.list("OWNER_PHONES").map((entry) => toOwnerEntry(entry, countryCode));
  } catch (error) {
    if (error instanceof DomainError) {
      throw new InvalidConfig("OWNER_PHONES", "contains an invalid phone number");
    }
    throw error;
  }
}

function toOwnerEntry(entry: string, countryCode: string): OwnerEntry {
  const separator = entry.indexOf(OWNER_NAME_SEPARATOR);
  const name = separator >= 0 ? entry.slice(0, separator).trim() : "";
  const phone = separator >= 0 ? entry.slice(separator + 1) : entry;
  return { phone: PhoneNumber.parse(phone, countryCode), name: name || null };
}

function readTimezone(read: EnvReader): string {
  const timezone = read.text("TIMEZONE");
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    throw new InvalidConfig("TIMEZONE", "unknown IANA time zone");
  }
  return timezone;
}

// Sin LLM_BASE_URL no hay IA: la asistente solo entiende los comandos fijos (como antes, sin claves).
function readAi(read: EnvReader): AiConfig | null {
  const baseUrl = read.optionalText("LLM_BASE_URL")?.replace(/\/+$/, "");
  if (!baseUrl) {
    return null;
  }
  return {
    baseUrl,
    apiKey: read.optionalText("LLM_API_KEY"),
    model: read.text("LLM_MODEL"),
    timeoutMs: read.positiveInt("AI_TIMEOUT_MS"),
    retryAttempts: read.positiveInt("AI_RETRY_ATTEMPTS"),
    historyMessages: read.nonNegativeInt("AI_HISTORY_MESSAGES"),
    historyHours: read.positiveInt("AI_HISTORY_HOURS"),
    forwardCooldownMinutes: read.nonNegativeInt("FORWARD_COOLDOWN_MINUTES"),
  };
}

function readSpeech(read: EnvReader): SpeechConfig | null {
  const apiKey = read.optionalText("ASSEMBLYAI_API_KEY");
  if (!apiKey) {
    return null;
  }
  return {
    apiKey,
    language: read.text("TRANSCRIPTION_LANGUAGE"),
    timeoutMs: read.positiveInt("TRANSCRIPTION_TIMEOUT_MS"),
  };
}

function readVoiceNoteMaxSeconds(read: EnvReader): number {
  const seconds = read.positiveInt("VOICE_NOTE_MAX_SECONDS");
  if (seconds > MAX_VOICE_NOTE_SECONDS) {
    throw new InvalidConfig("VOICE_NOTE_MAX_SECONDS", `at most ${MAX_VOICE_NOTE_SECONDS} (transcription limit)`);
  }
  return seconds;
}

// URL y token van juntos: uno sin el otro es casi seguro un error de configuración.
function readRatesApi(read: EnvReader): RatesApiConfig | null {
  const baseUrl = read.optionalText("RATES_API_URL");
  const token = read.optionalText("RATES_API_TOKEN");
  if (!baseUrl && !token) {
    return null;
  }
  if (!baseUrl || !token) {
    throw new InvalidConfig("RATES_API_URL/RATES_API_TOKEN", "both must be set, or neither");
  }
  if (!/^https?:\/\//.test(baseUrl)) {
    throw new InvalidConfig("RATES_API_URL", "must start with http:// or https://");
  }
  return { baseUrl, token, timeoutMs: read.positiveInt("RATES_API_TIMEOUT_MS") };
}

// Los dos valores van juntos: uno solo es casi seguro un error de configuración.
function readTelegram(read: EnvReader): TelegramConfig | null {
  const botToken = read.optionalText("TELEGRAM_BOT_TOKEN");
  const chatId = read.optionalText("TELEGRAM_CHAT_ID");
  if (!botToken && !chatId) {
    return null;
  }
  if (!botToken || !chatId) {
    throw new InvalidConfig("TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID", "both must be set, or neither");
  }
  return { botToken, chatId };
}
