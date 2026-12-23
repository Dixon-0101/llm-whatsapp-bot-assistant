import { InvalidPhoneNumber } from "./invalid_phone_number.js";

const NON_DIGITS = /\D/g;
const LOCAL_TRUNK_PREFIX = "0";
const LOCAL_NUMBER_LENGTH = 10;
const MIN_INTERNATIONAL_LENGTH = 11;
const MAX_INTERNATIONAL_LENGTH = 15;
const VISIBLE_SUFFIX_LENGTH = 4;
const WHATSAPP_USER_SERVER = "s.whatsapp.net";

/**
 * Teléfono en formato internacional, solo dígitos (E.164 sin "+"): `584121234567`.
 * Acepta formatos locales: con el código de país por defecto, "0412-123.45.67" → `584121234567`.
 */
export class PhoneNumber {
  private constructor(readonly digits: string) {}

  static parse(raw: string, defaultCountryCode: string): PhoneNumber {
    const digits = raw.replace(NON_DIGITS, "");
    return new PhoneNumber(toInternational(digits, defaultCountryCode));
  }

  /** Para números que ya vienen en formato internacional (p. ej. desde WhatsApp). */
  static fromInternational(digits: string): PhoneNumber {
    if (!isInternational(digits)) {
      throw new InvalidPhoneNumber();
    }
    return new PhoneNumber(digits);
  }

  toWhatsAppJid(): string {
    return `${this.digits}@${WHATSAPP_USER_SERVER}`;
  }

  equals(other: PhoneNumber): boolean {
    return this.digits === other.digits;
  }

  /** Versión apta para logs y mensajes: solo los últimos dígitos. */
  masked(): string {
    return `…${this.digits.slice(-VISIBLE_SUFFIX_LENGTH)}`;
  }
}

function toInternational(digits: string, defaultCountryCode: string): string {
  if (digits.startsWith(LOCAL_TRUNK_PREFIX) && digits.length === LOCAL_NUMBER_LENGTH + 1) {
    return defaultCountryCode + digits.slice(1);
  }
  if (digits.length === LOCAL_NUMBER_LENGTH) {
    return defaultCountryCode + digits;
  }
  if (isInternational(digits)) {
    return digits;
  }
  throw new InvalidPhoneNumber();
}

function isInternational(digits: string): boolean {
  return /^\d+$/.test(digits)
    && !digits.startsWith(LOCAL_TRUNK_PREFIX)
    && digits.length >= MIN_INTERNATIONAL_LENGTH
    && digits.length <= MAX_INTERNATIONAL_LENGTH;
}
