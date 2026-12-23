const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLOCK_TIME = /^(\d{1,2}):(\d{2})$/;
const MS_PER_MINUTE = 60 * 1000;

export interface LocalParts {
  readonly date: string;
  readonly hour: number;
  readonly minute: number;
}

/** Fechas y horas en la zona del comercio (p. ej. America/Caracas), sin librerías: con `Intl`. */
export class LocalClock {
  private readonly parts: Intl.DateTimeFormat;

  constructor(readonly timezone: string) {
    this.parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
      hourCycle: "h23",
    });
  }

  /** "2026-11-23" + "07:30" en la zona del comercio → instante. null si la fecha u hora no son válidas. */
  toInstant(date: string, time: string): Date | null {
    const day = ISO_DATE.exec(date);
    const clock = CLOCK_TIME.exec(time);
    if (!day || !clock || Number(clock[1]) > 23 || Number(clock[2]) > 59) {
      return null;
    }
    const wanted = Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]), Number(clock[1]), Number(clock[2]));
    // Se corrige por la diferencia de zona (dos pasadas por si cae en un cambio de horario).
    let guess = wanted;
    for (let pass = 0; pass < 2; pass += 1) {
      guess = wanted - (this.asUtcWallClock(new Date(guess)) - guess);
    }
    const result = new Date(guess);
    const check = this.partsOf(result);
    return check.date === date && check.hour === Number(clock[1]) && check.minute === Number(clock[2]) ? result : null;
  }

  partsOf(instant: Date): LocalParts {
    const values = Object.fromEntries(this.parts.formatToParts(instant).map((part) => [part.type, part.value]));
    return { date: `${values.year}-${values.month}-${values.day}`, hour: Number(values.hour), minute: Number(values.minute) };
  }

  /** Minutos desde la medianoche local. */
  minuteOfDay(instant: Date): number {
    const { hour, minute } = this.partsOf(instant);
    return hour * 60 + minute;
  }

  private asUtcWallClock(instant: Date): number {
    const { date, hour, minute } = this.partsOf(instant);
    const [year, month, day] = date.split("-").map(Number);
    return Date.UTC(year, month - 1, day, hour, minute) + (instant.getTime() % MS_PER_MINUTE);
  }
}

/** "07:30" → 450. */
export function minutesOf(time: string): number {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}
