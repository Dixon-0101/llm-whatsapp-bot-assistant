import { ChatId } from "../../domain/chat_id.js";
import type { Customer } from "../../domain/customer.js";
import { DebtStatement } from "../../domain/debt_statement.js";
import { MessageText } from "../../domain/message_text.js";
import { OutgoingMessage } from "../../domain/outgoing_message.js";
import type { PhoneNumber } from "../../domain/phone_number.js";
import { PinnedDebt } from "../../domain/pinned_debt.js";
import { describeError } from "../errors/describe_error.js";
import type { ChatPinner } from "../ports/chat_pinner.js";
import type { CustomerRepository } from "../ports/customer_repository.js";
import type { LedgerRepository } from "../ports/ledger_repository.js";
import type { LineIdentity } from "../ports/line_identity.js";
import type { Logger } from "../ports/logger.js";
import type { MessageSender } from "../ports/message_sender.js";
import type { Pacer } from "../ports/pacer.js";
import type { PinnedDebtRepository } from "../ports/pinned_debt_repository.js";
import type { SentMessage } from "../ports/sent_message.js";
import type { DebtTextFormatter } from "./debt_text_formatter.js";

export interface DebtPinServiceDeps {
  readonly customers: CustomerRepository;
  readonly ledger: LedgerRepository;
  readonly pins: PinnedDebtRepository;
  readonly sender: MessageSender;
  readonly pinner: ChatPinner;
  readonly line: LineIdentity;
  readonly pacer: Pacer;
  readonly texts: DebtTextFormatter;
  readonly now: () => Date;
  readonly logger: Logger;
}

/**
 * Mantiene fijado en el chat de cada cliente un mensaje con su saldo.
 * Como un mensaje solo se edita ~15 min, cada cambio envía uno nuevo, lo fija y desfija el anterior.
 * Es idempotente: si el saldo no cambió desde el último fijado, no envía nada.
 * Todo depende de la línea (número) actual del bot: un fijado o una presentación hechos desde otro número
 * (p. ej. uno baneado) no cuentan y se rehacen desde el nuevo.
 */
export class DebtPinService {
  constructor(private readonly deps: DebtPinServiceDeps) {}

  async refresh(customerId: string): Promise<void> {
    const customer = await this.deps.customers.findById(customerId);
    if (!customer) {
      this.deps.logger.warn("Debt refresh for unknown customer", { customerId });
      return;
    }
    const line = this.deps.line.current();
    const statement = DebtStatement.fromEntries(await this.deps.ledger.entriesFor(customerId));
    const stored = await this.deps.pins.find(customerId);
    const current = stored?.isOnLine(line) ? stored : null;
    if (statement.isSettled) {
      return this.settle(customer, current, stored);
    }
    if (current?.statementFingerprint === statement.fingerprint) {
      return;
    }
    await this.pinNewStatement(customer, statement, current, line);
  }

  /** Vuelve a fijar, en la línea actual, los mensajes que llevan `renewAfterDays` o más. */
  async renewDue(renewAfterDays: number): Promise<number> {
    const line = this.deps.line.current();
    const now = this.deps.now();
    const due = (await this.deps.pins.listAll())
      .filter((pinned) => pinned.isOnLine(line) && pinned.isDueForRenewal(now, renewAfterDays));
    for (const pinned of due) {
      await this.renew(pinned);
    }
    return due.length;
  }

  /**
   * Rehace en la línea actual hasta `batchSize` saldos que quedaron fijados en otro número.
   * Va por tandas a propósito: un número nuevo que escribe a muchos chats de golpe arriesga otro baneo.
   */
  async moveToCurrentLine(batchSize: number): Promise<number> {
    const line = this.deps.line.current();
    const pending = (await this.deps.pins.listAll())
      .filter((pinned) => !pinned.isOnLine(line))
      .slice(0, batchSize);
    for (const pinned of pending) {
      await this.refresh(pinned.customerId);
    }
    return pending.length;
  }

  private async pinNewStatement(
    customer: Customer,
    statement: DebtStatement,
    current: PinnedDebt | null,
    line: PhoneNumber,
  ): Promise<void> {
    await this.introduceIfNeeded(customer, line);
    const sent = await this.send(customer, this.deps.texts.customerDebt(customer, statement, this.deps.now()));
    await this.deps.pinner.pin(sent.ref);
    await this.unpinQuietly(current);
    await this.deps.pins.save(new PinnedDebt({
      customerId: customer.id,
      line,
      messageRef: sent.ref,
      statementFingerprint: statement.fingerprint,
      pinnedAt: this.deps.now(),
    }));
  }

  // Un fijado de otra línea no se puede tocar (ese chat ya no es nuestro): solo se olvida.
  private async settle(customer: Customer, current: PinnedDebt | null, stored: PinnedDebt | null): Promise<void> {
    if (stored) {
      await this.deps.pins.remove(customer.id);
    }
    if (!current) {
      return;
    }
    await this.unpinQuietly(current);
    await this.send(customer, this.deps.texts.customerSettled(customer));
  }

  private async introduceIfNeeded(customer: Customer, line: PhoneNumber): Promise<void> {
    if (customer.wasIntroducedOn(line)) {
      return;
    }
    await this.send(customer, this.deps.texts.customerIntro(customer));
    customer.markIntroducedOn(line);
    await this.deps.customers.update(customer);
  }

  private async send(customer: Customer, text: string): Promise<SentMessage> {
    await this.deps.pacer.waitBeforeReply();
    const chatId = ChatId.from(customer.phone.toWhatsAppJid());
    return this.deps.sender.send(new OutgoingMessage(chatId, MessageText.from(text)));
  }

  // Si el anterior no se puede desfijar, el nuevo ya quedó fijado: se registra y se sigue.
  private async unpinQuietly(current: PinnedDebt | null): Promise<void> {
    if (!current) {
      return;
    }
    try {
      await this.deps.pinner.unpin(current.messageRef);
    } catch (error) {
      this.deps.logger.warn("Could not unpin previous debt message", {
        customerId: current.customerId,
        error: describeError(error),
      });
    }
  }

  private async renew(pinned: PinnedDebt): Promise<void> {
    try {
      await this.deps.pinner.pin(pinned.messageRef);
      await this.deps.pins.save(pinned.renewedAt(this.deps.now()));
    } catch (error) {
      this.deps.logger.error("Debt pin renewal failed", { customerId: pinned.customerId, error: describeError(error) });
    }
  }
}
