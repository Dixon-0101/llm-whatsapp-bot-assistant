import type { Pool } from "pg";
import type { ReminderRepository } from "../../application/ports/reminder_repository.js";
import { ChatId } from "../../domain/chat_id.js";
import { PhoneNumber } from "../../domain/phone_number.js";
import { Reminder, type ReminderRequester } from "../../domain/reminder.js";
import { businessIdOf, catalogIdOf, ensurePerson } from "./reference_sql.js";

const PENDING = "r.sent_at IS NULL AND r.cancelled_at IS NULL";
// El cliente del aviso es la relación del comercio con la persona destinataria (null si es la dueña, p. ej.).
const SELECT = `SELECT r.uuid AS id, p.phone, c.uuid AS customer_id, r.due_at, r.topic, r.about_debt,
    q.code AS requested_by, r.created_at, r.source_operation_id
  FROM reminder r
  JOIN person p ON p.id = r.recipient_person_id
  JOIN reminder_requester q ON q.id = r.requester_id
  LEFT JOIN customer c ON c.business_id = r.business_id AND c.person_id = r.recipient_person_id AND c.deleted_at IS NULL
  WHERE r.business_id = ${businessIdOf("$1")} AND r.deleted_at IS NULL`;
const BY_RECIPIENT = "r.recipient_person_id = (SELECT id FROM person WHERE phone = $2)";

interface ReminderRow {
  id: string;
  phone: string;
  customer_id: string | null;
  due_at: Date;
  topic: string;
  about_debt: boolean;
  requested_by: ReminderRequester;
  created_at: Date;
  source_operation_id: string;
}

/** Avisos programados de un comercio en PostgreSQL. Cada aviso va a una persona (por su teléfono). */
export class PostgresReminderRepository implements ReminderRepository {
  constructor(
    private readonly pool: Pool,
    private readonly businessId: string,
  ) {}

  async add(reminder: Reminder): Promise<boolean> {
    const personId = await ensurePerson(this.pool, phoneOf(reminder.chatId.value));
    const result = await this.pool.query(
      `INSERT INTO reminder (uuid, business_id, recipient_person_id, due_at, topic, about_debt, requester_id,
         created_at, source_operation_id)
       VALUES ($1, ${businessIdOf("$2")}, $3, $4, $5, $6, ${catalogIdOf("reminder_requester", "$7")}, $8, $9)
       ON CONFLICT DO NOTHING`,
      [reminder.id, this.businessId, personId, reminder.dueAt, reminder.topic, reminder.aboutDebt,
        reminder.requestedBy, reminder.createdAt, reminder.sourceOperationId],
    );
    return result.rowCount === 1;
  }

  async pendingFor(chatJid: string): Promise<Reminder[]> {
    const result = await this.pool.query<ReminderRow>(
      `${SELECT} AND ${BY_RECIPIENT} AND ${PENDING} ORDER BY r.due_at`,
      [this.businessId, phoneOf(chatJid)],
    );
    return result.rows.map(toReminder);
  }

  async due(now: Date, limit: number): Promise<Reminder[]> {
    const result = await this.pool.query<ReminderRow>(
      `${SELECT} AND r.due_at <= $2 AND ${PENDING} ORDER BY r.due_at LIMIT $3`,
      [this.businessId, now, limit],
    );
    return result.rows.map(toReminder);
  }

  async markSent(id: string, at: Date): Promise<void> {
    await this.pool.query(
      `UPDATE reminder SET sent_at = $3 WHERE business_id = ${businessIdOf("$1")} AND uuid = $2`,
      [this.businessId, id, at],
    );
  }

  async cancelPendingFor(chatJid: string, at: Date): Promise<number> {
    const result = await this.pool.query(
      `UPDATE reminder r SET cancelled_at = $3
       WHERE r.business_id = ${businessIdOf("$1")} AND ${BY_RECIPIENT} AND ${PENDING}`,
      [this.businessId, phoneOf(chatJid), at],
    );
    return result.rowCount ?? 0;
  }

  async cancel(id: string, at: Date): Promise<void> {
    await this.pool.query(
      `UPDATE reminder r SET cancelled_at = $3 WHERE r.business_id = ${businessIdOf("$1")} AND r.uuid = $2 AND ${PENDING}`,
      [this.businessId, id, at],
    );
  }
}

// Los avisos siempre van al teléfono (ver ReminderTargetResolver), nunca a un chat por LID.
function phoneOf(chatJid: string): string {
  const phone = ChatId.from(chatJid).toPhone();
  if (!phone) {
    throw new Error("A reminder needs a phone number chat");
  }
  return phone.digits;
}

function toReminder(row: ReminderRow): Reminder {
  return new Reminder({
    id: row.id,
    chatId: ChatId.from(PhoneNumber.fromInternational(row.phone).toWhatsAppJid()),
    customerId: row.customer_id,
    dueAt: row.due_at,
    topic: row.topic,
    aboutDebt: row.about_debt,
    requestedBy: row.requested_by,
    createdAt: row.created_at,
    sourceOperationId: row.source_operation_id,
  });
}
