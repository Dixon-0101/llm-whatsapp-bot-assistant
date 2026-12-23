const BACKOFF_FACTOR = 2;
// ±20 %: evita que varias sesiones reconecten al mismo ritmo exacto (patrón de bot).
const JITTER_RATIO = 0.2;

export interface BackoffSettings {
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
}

/** Espera creciente entre reintentos: base, base·2, base·4… hasta un máximo, con variación aleatoria. */
export class ExponentialBackoff {
  constructor(
    private readonly settings: BackoffSettings,
    private readonly random: () => number = Math.random,
  ) {}

  /** `attempt` empieza en 1. */
  delayFor(attempt: number): number {
    const exponential = this.settings.baseDelayMs * BACKOFF_FACTOR ** (attempt - 1);
    const capped = Math.min(exponential, this.settings.maxDelayMs);
    const jitter = capped * JITTER_RATIO * (this.random() * 2 - 1);
    return Math.max(0, Math.round(capped + jitter));
  }
}
