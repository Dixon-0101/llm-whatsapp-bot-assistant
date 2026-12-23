import { randomUUID } from "node:crypto";
import { Currency } from "../../../../domain/currency.js";
import { nameKey } from "../../../../domain/display_name.js";
import { InvalidPaymentMethod } from "../../../../domain/invalid_payment_method.js";
import { PaymentMethod, type PaymentMethodFields } from "../../../../domain/payment_method.js";
import { PaymentMethodKind } from "../../../../domain/payment_method_kind.js";
import type { PaymentMethodRepository } from "../../../ports/payment_method_repository.js";
import type { BankDirectory } from "../../../payment_methods/bank_directory.js";
import type { PaymentMethodsText } from "../../../payment_methods/payment_methods_text.js";
import type { AgentTool, ToolResult } from "../../agent_tool.js";
import type { ToolDefinition } from "../../tool_definition.js";
import { textArg } from "../command_tool.js";

interface BankChoice {
  readonly name: string | null;
  readonly code: string | null;
}

// Moneda por defecto de cada tipo; efectivo y otros la tienen que decir.
const DEFAULT_CURRENCY: Partial<Record<PaymentMethodKind, Currency>> = {
  [PaymentMethodKind.PAGO_MOVIL]: Currency.VES,
  [PaymentMethodKind.TRANSFER]: Currency.VES,
  [PaymentMethodKind.ZELLE]: Currency.USD,
  [PaymentMethodKind.BINANCE]: Currency.USD,
};

/**
 * La dueña agrega un método de pago o le cambia los datos («el pago móvil Banesco ahora es al 0414…»). Hay uno por
 * tipo y banco; si ya existe (aunque esté quitado), se actualiza y se reactiva. Devuelve cómo lo verán los clientes.
 */
export class UpsertPaymentMethodTool implements AgentTool {
  readonly changesData = true;

  constructor(
    readonly definition: ToolDefinition,
    private readonly methods: PaymentMethodRepository,
    private readonly kindNames: Readonly<Record<PaymentMethodKind, string>>,
    private readonly text: PaymentMethodsText,
    private readonly banks: BankDirectory,
    private readonly newId: () => string = randomUUID,
  ) {}

  // Pago Móvil y transferencia son a bancos venezolanos: se reconoce el banco y se pone su código oficial. Uno que no
  // está en la lista solo se acepta con el código que dé la dueña (p. ej. un banco nuevo).
  private bank(kind: PaymentMethodKind, name: string, code: string): BankChoice | { error: string } {
    if (!name && !code) {
      return { name: null, code: null };
    }
    const resolved = this.banks.resolve(name || null, code || null);
    if (resolved.kind === "found") {
      return { name: resolved.name, code: resolved.code };
    }
    if (resolved.kind === "mismatch") {
      const other = resolved.codeBelongsTo ? ` (${code} is ${resolved.codeBelongsTo})` : "";
      return { error: `The code of ${resolved.name} is ${resolved.code}, not ${code}${other}. Ask the owner which is right; nothing was saved.` };
    }
    const needsCode = kind === PaymentMethodKind.PAGO_MOVIL || kind === PaymentMethodKind.TRANSFER;
    if (needsCode && !/^\d{4}$/.test(code)) {
      return { error: `Unknown Venezuelan bank «${name}». Ask the owner for its 4-digit code; nothing was saved.` };
    }
    return { name: name || null, code: code || null };
  }

  // Los métodos cargados antes como texto libre («otro») se reemplazan al dictarlos de nuevo con el mismo nombre.
  private async retireFreeTextTwin(method: PaymentMethod): Promise<void> {
    const twins = (await this.methods.listActive()).filter((other) => other.id !== method.id
      && other.kind === PaymentMethodKind.OTHER && nameKey(other.name) === nameKey(method.name));
    for (const twin of twins) {
      await this.methods.save(twin.with({ active: false }));
    }
  }

  async execute(args: Readonly<Record<string, unknown>>): Promise<ToolResult> {
    const kind = textArg(args, "kind") as PaymentMethodKind;
    if (!Object.values(PaymentMethodKind).includes(kind)) {
      return { error: `kind must be one of: ${Object.values(PaymentMethodKind).join(", ")}.` };
    }
    const currency = (textArg(args, "currency").toUpperCase() || DEFAULT_CURRENCY[kind]) as Currency | undefined;
    if (!currency || !Object.values(Currency).includes(currency)) {
      return { error: "currency must be USD, VES or EUR: ask which currency this method receives." };
    }
    const bank = this.bank(kind, textArg(args, "bank"), textArg(args, "bank_code"));
    if ("error" in bank) {
      return bank;
    }
    const fields: PaymentMethodFields = {
      bank: bank.name, bankCode: bank.code, phone: textArg(args, "phone"),
      idDocument: textArg(args, "id_document"), account: textArg(args, "account"), email: textArg(args, "email"),
      holder: textArg(args, "holder"), notes: textArg(args, "notes"),
    };
    try {
      // Se arma primero (descarta los datos que no van en ese tipo) y con eso se busca si ya existe.
      const draft = new PaymentMethod({ id: this.newId(), ...fields, kind, name: this.kindNames[kind], currency, active: true });
      const changes = { ...fields, kind, currency, active: true, name: [this.kindNames[kind], draft.bank].filter(Boolean).join(" ") };
      const existing = await this.methods.findByKey(draft.with(changes).key);
      const method = existing ? existing.with(changes) : draft.with(changes);
      await this.methods.save(method);
      await this.retireFreeTextTwin(method);
      return { saved: true, created: !existing, name: method.name, customers_will_see: this.text.format([method]) };
    } catch (error) {
      if (error instanceof InvalidPaymentMethod) {
        return { error: `Missing data for this payment method: ${error.missing.join("; ")}. Ask the owner; nothing was saved.` };
      }
      throw error;
    }
  }
}
