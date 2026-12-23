import { AssistantReplyBuilder } from "../../src/application/agent/assistant_reply_builder.js";
import type { AgentTool } from "../../src/application/agent/agent_tool.js";
import { ToolBoxFactory } from "../../src/application/agent/tool_box_factory.js";
import { CommandTool, textArg } from "../../src/application/agent/tools/command_tool.js";
import { ForwardToOwnerTool } from "../../src/application/agent/tools/forward_to_owner_tool.js";
import { ListCustomersTool } from "../../src/application/agent/tools/list_customers_tool.js";
import { MyBalanceTool } from "../../src/application/agent/tools/my_balance_tool.js";
import { CommandName } from "../../src/application/commands/command_name.js";
import type { OwnerCommand } from "../../src/application/commands/owner_command.js";
import type { ChatModel } from "../../src/application/agent/chat_model.js";
import { MessageText } from "../../src/domain/message_text.js";
import { OutgoingMessage } from "../../src/domain/outgoing_message.js";
import { PhoneNumber } from "../../src/domain/phone_number.js";
import { TOOL_DEFINITIONS } from "../../src/config/assistant_tools.js";
import { ConfiguredOwnerDirectory } from "../../src/infrastructure/owners/configured_owner_directory.js";
import { FakeConversationHistory } from "../fakes/fake_conversation_history.js";
import { RecordingMessageSender } from "../fakes/recording_message_sender.js";
import { SilentLogger } from "../fakes/silent_logger.js";
import { TEST_NOW } from "./debt_fixtures_clock.js";
import { MoneyFormatter } from "../../src/application/debt/money_formatter.js";
import { CurrencyConverter } from "../../src/application/rates/currency_converter.js";
import { CURRENCY_NAMES, CURRENCY_SYMBOLS, DISPLAY_LOCALE } from "../../src/config/currencies.js";
import { buildOwnerHarness, OWNER_PHONE } from "./owner_harness.js";

export const FALLBACK_TEXT = "respuesta sin IA";
export const DELEGATE_PHONE = "584125550303";
export const OWNER_UNAVAILABLE_TEXT = "repítemelo en un minuto";
export const CUSTOMER_UNAVAILABLE_TEXT = "escríbeme en unos minutos";
export const PARTIAL_FAILURE_TEXT = "se me cortó";
export const CUSTOMER_PARTIAL_FAILURE_TEXT = "ya le pasé tu mensaje a Ana";

/** Arma la asistente como en bootstrap, con un modelo falso y repositorios en memoria. */
export function buildAssistantHarness(model: ChatModel, minutes: { now?: () => Date } = {}) {
  const owner = buildOwnerHarness();
  const sender = new RecordingMessageSender();
  const logger = new SilentLogger();
  const now = minutes.now ?? (() => TEST_NOW);
  const command = (name: CommandName): OwnerCommand => owner.commands.get(name) as OwnerCommand;
  const entryArgs = (args: Readonly<Record<string, unknown>>) => [
    textArg(args, "nickname"), textArg(args, "amount"), textArg(args, "currency"),
    ...textArg(args, "description").split(" ").filter(Boolean),
  ];
  const ownerTools: AgentTool[] = [
    new CommandTool(TOOL_DEFINITIONS.registerCustomer, true, command(CommandName.REGISTER_CUSTOMER), owner.runner,
      (args) => [textArg(args, "phone"), textArg(args, "nickname")]),
    new CommandTool(TOOL_DEFINITIONS.recordSale, true, command(CommandName.RECORD_SALE), owner.runner, entryArgs),
    new CommandTool(TOOL_DEFINITIONS.recordPayment, true, command(CommandName.RECORD_PAYMENT), owner.runner, entryArgs),
    new ListCustomersTool(TOOL_DEFINITIONS.listCustomers, owner.customers),
  ];
  const customerTools: AgentTool[] = [
    new MyBalanceTool(TOOL_DEFINITIONS.myBalance, owner.customers, owner.ledger,
      new MoneyFormatter(CURRENCY_SYMBOLS, DISPLAY_LOCALE), CURRENCY_NAMES, new CurrencyConverter(owner.rates)),
    new ForwardToOwnerTool(TOOL_DEFINITIONS.forwardToOwner, {
      owners: [PhoneNumber.fromInternational(OWNER_PHONE)],
      template: "📩 {name} ({phone}): {summary}",
      unknownName: "Desconocido",
      cooldownMinutes: 10,
    }, owner.customers, sender, now),
  ];
  const assistant = new AssistantReplyBuilder({
    model,
    owners: new ConfiguredOwnerDirectory([
      { phone: PhoneNumber.fromInternational(OWNER_PHONE), name: "Ana" },
      { phone: PhoneNumber.fromInternational(DELEGATE_PHONE), name: "Luis" },
    ]),
    ownerTools: new ToolBoxFactory(ownerTools),
    customerTools: new ToolBoxFactory(customerTools),
    prompts: {
      owner: "OWNER PROMPT. {speaker_line}",
      customer: "CUSTOMER PROMPT",
      todayLine: "Hoy: {date}",
      ownerSpeakerLine: "Hablas con Ana, la dueña.",
      delegateSpeakerLine: "Hablas con {speaker}, autorizado por Ana.",
      quotedMessage: "[cita: {quoted}] {text}",
      voiceNote: "[voz] {text}",
      videoAttached: "[video] {text}",
    },
    ownerName: "Ana",
    history: new FakeConversationHistory(),
    window: { maxMessages: 20, maxAgeHours: 24 },
    fallback: { buildReply: async (message) => new OutgoingMessage(message.chatId, MessageText.from(FALLBACK_TEXT)) },
    partialFailureTexts: { owner: PARTIAL_FAILURE_TEXT, customer: CUSTOMER_PARTIAL_FAILURE_TEXT },
    worksWithoutModel: (message, isOwner) => isOwner && message.text.value.startsWith("venta"),
    unavailableTexts: { owner: OWNER_UNAVAILABLE_TEXT, customer: CUSTOMER_UNAVAILABLE_TEXT },
    today: () => "sábado, 21 de noviembre de 2026",
    now,
    logger,
  });
  return { assistant, owner, sender, logger };
}
