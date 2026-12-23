import type { Pool } from "pg";
import { ChatRole } from "../../application/agent/chat_role.js";
import type { ChatTurn } from "../../application/agent/chat_turn.js";
import type { ConversationHistory } from "../../application/ports/conversation_history.js";
import type { LineIdentity } from "../../application/ports/line_identity.js";
import type { MessageLog } from "../../application/ports/message_log.js";
import type { SentMessage } from "../../application/ports/sent_message.js";
import type { IncomingMessage } from "../../domain/incoming_message.js";
import { MessageDirection } from "../../domain/message_direction.js";
import type { OutgoingMessage } from "../../domain/outgoing_message.js";
import { businessIdOf, catalogIdOf, ensureLine, ensurePerson } from "./reference_sql.js";

interface MessageRow {
  readonly direction: MessageDirection;
  readonly chatJid: string;
  readonly counterpartPhone: string | null;
  readonly externalId: string;
  readonly body: string;
  readonly createdAt: Date;
  // Fotos/videos del mensaje (0 = solo texto).
  readonly mediaCount?: number;
}

/** Historial de mensajes de un comercio en PostgreSQL: cada mensaje con su línea del bot y la persona del otro lado. */
export class PostgresMessageLog implements MessageLog, ConversationHistory {
  constructor(
    private readonly pool: Pool,
    private readonly businessId: string,
    private readonly line: LineIdentity,
    private readonly now: () => Date,
  ) {}

  claimInbound(message: IncomingMessage): Promise<boolean> {
    return this.insert({
      direction: MessageDirection.INBOUND,
      chatJid: message.chatId.value,
      counterpartPhone: message.senderPhone?.digits ?? null,
      externalId: message.id,
      body: message.text.value,
      createdAt: message.receivedAt,
    });
  }

  async recordOutbound(message: OutgoingMessage, sent: SentMessage): Promise<void> {
    await this.insert({
      direction: MessageDirection.OUTBOUND,
      chatJid: message.chatId.value,
      counterpartPhone: message.chatId.toPhone()?.digits ?? null,
      externalId: sent.ref.value,
      body: message.text.value,
      createdAt: this.now(),
      mediaCount: message.media.length,
    });
  }

  async recentTurns(message: IncomingMessage, limit: number, since: Date): Promise<ChatTurn[]> {
    const result = await this.pool.query<{ direction: MessageDirection; body: string }>(
      `SELECT direction, body FROM (
         SELECT d.code AS direction, m.body, m.created_at, m.id FROM message m
         JOIN bot_line l ON l.id = m.line_id
         JOIN message_direction d ON d.id = m.direction_id
         WHERE l.business_id = ${businessIdOf("$1")} AND m.created_at >= $3
           AND (m.chat_jid = $2 OR m.person_id = (SELECT id FROM person WHERE phone = $6))
           -- El mensaje que se responde (y los que se juntaron con él) no son historial: van como mensaje actual.
           AND NOT (d.code = 'inbound' AND m.external_id = ANY($4::text[]))
           -- Fotos/videos enviados: el modelo imitaba su pie y creía haberlos mostrado (la herramienta ya lo informa).
           AND m.media_count = 0
         ORDER BY m.created_at DESC, m.id DESC
         LIMIT $5
       ) recent ORDER BY created_at, id`,
      // Por chat o por persona: WhatsApp puede entregar al mismo cliente como LID al escribir y por
      // número al recibir (p. ej. el saldo fijado), y la asistente debe ver ambas partes.
      [this.businessId, message.chatId.value, since, [message.id, ...message.mergedIds], limit, message.senderPhone?.digits ?? null],
    );
    return result.rows.map((row) => ({
      role: row.direction === MessageDirection.INBOUND ? ChatRole.USER : ChatRole.ASSISTANT,
      text: row.body,
    }));
  }

  async hasNewerInbound(message: IncomingMessage): Promise<boolean> {
    // ">=": WhatsApp da la hora en segundos; dos mensajes del mismo segundo cuentan como posteriores.
    const result = await this.pool.query<{ newer: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM message m
         JOIN bot_line l ON l.id = m.line_id
         JOIN message_direction d ON d.id = m.direction_id
         WHERE l.business_id = ${businessIdOf("$1")} AND d.code = 'inbound' AND m.created_at >= $3 AND m.external_id <> $4
           AND (m.chat_jid = $2 OR m.person_id = (SELECT id FROM person WHERE phone = $5))
       ) AS newer`,
      [this.businessId, message.chatId.value, message.receivedAt, message.id, message.senderPhone?.digits ?? null],
    );
    return result.rows[0]?.newer ?? false;
  }

  private async insert(row: MessageRow): Promise<boolean> {
    const lineId = await ensureLine(this.pool, this.businessId, this.line.current().digits);
    const personId = row.counterpartPhone ? await ensurePerson(this.pool, row.counterpartPhone) : null;
    const result = await this.pool.query(
      `INSERT INTO message (line_id, direction_id, person_id, chat_jid, external_id, body, created_at, media_count)
       VALUES ($1, ${catalogIdOf("message_direction", "$2")},
         -- Sin teléfono (chat por LID): la persona es la de los mensajes anteriores de ese chat.
         coalesce($3::bigint, (SELECT person_id FROM message WHERE chat_jid = $4 AND person_id IS NOT NULL
                               ORDER BY created_at DESC LIMIT 1)),
         $4, $5, $6, $7, $8)
       ON CONFLICT ON CONSTRAINT message_external_unique DO NOTHING`,
      [lineId, row.direction, personId, row.chatJid, row.externalId, row.body, row.createdAt, row.mediaCount ?? 0],
    );
    return result.rowCount === 1;
  }
}
