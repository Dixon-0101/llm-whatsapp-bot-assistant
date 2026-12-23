import type { Reminder } from "../../domain/reminder.js";

/** Avisos programados de UN comercio. */
export interface ReminderRepository {
  /** Guarda el aviso. false si ya existía (misma operación). */
  add(reminder: Reminder): Promise<boolean>;
  /** Avisos sin enviar ni cancelar de un chat, del más próximo al más lejano. */
  pendingFor(chatJid: string): Promise<Reminder[]>;
  /** Avisos sin enviar ni cancelar cuya hora ya llegó, los más viejos primero. */
  due(now: Date, limit: number): Promise<Reminder[]>;
  markSent(id: string, at: Date): Promise<void>;
  /** Cancela los pendientes de un chat; devuelve cuántos. */
  cancelPendingFor(chatJid: string, at: Date): Promise<number>;
  cancel(id: string, at: Date): Promise<void>;
}
