import { InvalidConfig } from "./invalid_config.js";

type Env = Readonly<Record<string, string | undefined>>;
const LIST_SEPARATOR = ",";

/** Lee y valida variables de entorno, con valores por defecto. */
export class EnvReader {
  constructor(
    private readonly env: Env,
    private readonly defaults: Readonly<Record<string, string>>,
  ) {}

  text(name: string): string {
    const value = this.env[name]?.trim() || this.defaults[name];
    if (!value) {
      throw new InvalidConfig(name, "is required");
    }
    return value;
  }

  optionalText(name: string): string | null {
    return this.env[name]?.trim() || null;
  }

  list(name: string): string[] {
    const value = this.optionalText(name) ?? this.defaults[name] ?? "";
    return value.split(LIST_SEPARATOR).map((item) => item.trim()).filter(Boolean);
  }

  nonNegativeInt(name: string): number {
    const value = Number(this.text(name));
    if (!Number.isInteger(value) || value < 0) {
      throw new InvalidConfig(name, "expected a non-negative integer");
    }
    return value;
  }

  positiveInt(name: string): number {
    const value = this.nonNegativeInt(name);
    if (value === 0) {
      throw new InvalidConfig(name, "expected a positive integer");
    }
    return value;
  }

  oneOf<T extends string>(name: string, allowed: readonly T[]): T {
    const value = this.text(name);
    if (!(allowed as readonly string[]).includes(value)) {
      throw new InvalidConfig(name, `expected one of ${allowed.join(", ")}`);
    }
    return value as T;
  }
}
