import type { ReminderRepository } from "../../src/application/ports/reminder_repository.js";
import type { Reminder } from "../../src/domain/reminder.js";

interface Stored {
  reminder: Reminder;
  sentAt: Date | null;
  cancelledAt: Date | null;
}

/** Avisos en memoria, idempotentes por operación como en la base. */
export class InMemoryReminderRepository implements ReminderRepository {
  readonly stored: Stored[] = [];

  async add(reminder: Reminder): Promise<boolean> {
    if (this.stored.some(({ reminder: other }) => other.sourceOperationId === reminder.sourceOperationId)) {
      return false;
    }
    this.stored.push({ reminder, sentAt: null, cancelledAt: null });
    return true;
  }

  async pendingFor(chatJid: string): Promise<Reminder[]> {
    return this.pending().filter((reminder) => reminder.chatId.value === chatJid);
  }

  async due(now: Date, limit: number): Promise<Reminder[]> {
    return this.pending().filter((reminder) => reminder.dueAt <= now).slice(0, limit);
  }

  async markSent(id: string, at: Date): Promise<void> {
    this.find(id).sentAt = at;
  }

  async cancelPendingFor(chatJid: string, at: Date): Promise<number> {
    const pending = this.stored.filter((item) => isPending(item) && item.reminder.chatId.value === chatJid);
    pending.forEach((item) => { item.cancelledAt = at; });
    return pending.length;
  }

  async cancel(id: string, at: Date): Promise<void> {
    this.find(id).cancelledAt = at;
  }

  private pending(): Reminder[] {
    return this.stored.filter(isPending).map((item) => item.reminder)
      .sort((left, right) => left.dueAt.getTime() - right.dueAt.getTime());
  }

  private find(id: string): Stored {
    const found = this.stored.find((item) => item.reminder.id === id);
    if (!found) {
      throw new Error(`No reminder ${id}`);
    }
    return found;
  }
}

function isPending(item: Stored): boolean {
  return item.sentAt === null && item.cancelledAt === null;
}
