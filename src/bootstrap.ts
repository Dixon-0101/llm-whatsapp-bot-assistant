import { AssemblyAI } from "assemblyai";
import pg from "pg";
import { pino, type Logger as Pino } from "pino";
import { AssistantReplyBuilder } from "./application/agent/assistant_reply_builder.js";
import type { AgentTool } from "./application/agent/agent_tool.js";
import { ToolBoxFactory } from "./application/agent/tool_box_factory.js";
import { CommandTool, textArg } from "./application/agent/tools/command_tool.js";
import { ConvertCurrencyTool } from "./application/agent/tools/convert_currency_tool.js";
import { CustomerPaymentTool } from "./application/agent/tools/customer_payment_tool.js";
import { CustomerOrderTool } from "./application/agent/tools/catalog/customer_order_tool.js";
import { RecordPaymentTool } from "./application/agent/tools/record_payment_tool.js";
import { CustomerCatalogTool } from "./application/agent/tools/catalog/customer_catalog_tool.js";
import { ListProductsTool } from "./application/agent/tools/catalog/list_products_tool.js";
import { ProductSaleTool } from "./application/agent/tools/catalog/product_sale_tool.js";
import { RemoveProductTool } from "./application/agent/tools/catalog/remove_product_tool.js";
import { StockAction, StockTool } from "./application/agent/tools/catalog/stock_tool.js";
import { UpsertProductTool } from "./application/agent/tools/catalog/upsert_product_tool.js";
import { ItemizedSaleService } from "./application/catalog/itemized_sale_service.js";
import type { ProductRepository } from "./application/ports/product_repository.js";
import { PostgresItemizedSaleStore } from "./infrastructure/postgres/postgres_itemized_sale_store.js";
import { PostgresProductRepository } from "./infrastructure/postgres/postgres_product_repository.js";
import { PaymentApplier } from "./application/debt/payment_applier.js";
import { RecordPaymentCommand } from "./application/commands/record_payment_command.js";
import { ReversePaymentCommand } from "./application/commands/reverse_payment_command.js";
import { ConfirmPaymentsCommand } from "./application/commands/confirm_payments_command.js";
import { PendingPaymentsCommand } from "./application/commands/pending_payments_command.js";
import { PaymentEvidence } from "./domain/payment_evidence.js";
import { RestorePaymentCommand } from "./application/commands/restore_payment_command.js";
import {
  CUSTOMER_WORD_PAYMENT_TEXTS, IMAGE_WITHOUT_CAPTION, PAID_IN_FULL_PHRASES, MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, RECEIPT_MAX_AGE_DAYS, RECEIPT_TEXTS,
  UNREADABLE_IMAGE, UNREADABLE_VIDEO, VIDEO_WITHOUT_CAPTION,
} from "./config/images.js";
import { MediaReader } from "./infrastructure/whatsapp/media_reader.js";
import { MediaKind } from "./domain/media_attachment.js";
import { ForwardToOwnerTool } from "./application/agent/tools/forward_to_owner_tool.js";
import { ListCustomersTool } from "./application/agent/tools/list_customers_tool.js";
import { MyBalanceTool } from "./application/agent/tools/my_balance_tool.js";
import { AmountParser } from "./application/commands/amount_parser.js";
import { CommandName } from "./application/commands/command_name.js";
import { CommandParser } from "./application/commands/command_parser.js";
import { CommandRunner } from "./application/commands/command_runner.js";
import { CustomerFinder } from "./application/commands/customer_finder.js";
import { HelpCommand } from "./application/commands/help_command.js";
import { ListDebtsCommand } from "./application/commands/list_debts_command.js";
import type { OwnerCommand } from "./application/commands/owner_command.js";
import type { ConversationHistory } from "./application/ports/conversation_history.js";
import type { OwnerDirectory } from "./application/ports/owner_directory.js";
import { OwnerCommandService } from "./application/commands/owner_command_service.js";
import { RecordEntryCommand } from "./application/commands/record_entry_command.js";
import { RegisterCustomerCommand } from "./application/commands/register_customer_command.js";
import { ShowDebtCommand } from "./application/commands/show_debt_command.js";
import { DebtPinService } from "./application/debt/debt_pin_service.js";
import { DebtTextFormatter } from "./application/debt/debt_text_formatter.js";
import { MoneyFormatter } from "./application/debt/money_formatter.js";
import type { EventBus } from "./application/events/event_bus.js";
import { LoggingMessageSender } from "./application/history/logging_message_sender.js";
import { IncomingMessageHandler } from "./application/incoming_message_handler.js";
import { TypingIndicator } from "./application/reply/typing_indicator.js";
import { BaileysChatActivity } from "./infrastructure/whatsapp/baileys_chat_activity.js";
import { KeywordIntentClassifier } from "./application/intent/keyword_intent_classifier.js";
import type { CustomerRepository } from "./application/ports/customer_repository.js";
import type { LedgerRepository } from "./application/ports/ledger_repository.js";
import type { Logger } from "./application/ports/logger.js";
import type { MessageLog } from "./application/ports/message_log.js";
import type { MessageSender } from "./application/ports/message_sender.js";
import type { Notifier } from "./application/ports/notifier.js";
import type { Pacer } from "./application/ports/pacer.js";
import type { WhatsAppDirectory } from "./application/ports/whatsapp_directory.js";
import { AlwaysQuotePolicy } from "./application/reply/always_quote_policy.js";
import { AutoQuotePolicy } from "./application/reply/auto_quote_policy.js";
import { MessageRouter } from "./application/reply/message_router.js";
import { NeverQuotePolicy } from "./application/reply/never_quote_policy.js";
import { QuoteMode } from "./application/reply/quote_mode.js";
import type { QuotePolicy } from "./application/reply/quote_policy.js";
import { QuotingReplyBuilder } from "./application/reply/quoting_reply_builder.js";
import type { ReplyBuilder } from "./application/reply/reply_builder.js";
import { ReplyService } from "./application/reply/reply_service.js";
import { TemplateReply } from "./application/reply/template_reply.js";
import { renderTemplate } from "./application/text/render_template.js";
import { DisabledSpeechToText } from "./application/voice/disabled_speech_to_text.js";
import { DisabledExchangeRates } from "./application/rates/disabled_exchange_rates.js";
import { CurrencyConverter } from "./application/rates/currency_converter.js";
import type { ExchangeRates } from "./application/ports/exchange_rates.js";
import type { ChatActivity } from "./application/ports/chat_activity.js";
import { RatesApiClient } from "./infrastructure/rates/rates_api_client.js";
import { TranscriptionHints } from "./application/voice/transcription_hints.js";
import { VoiceNoteProblemReplyBuilder } from "./application/reply/voice_note_problem_reply_builder.js";
import type { SpeechToText } from "./application/ports/speech_to_text.js";
import { TRANSCRIPTION_HINT_TEMPLATES, UNREADABLE_VOICE_NOTE_PLACEHOLDER, VOICE_NOTE_PROBLEM_TEXTS } from "./config/voice_notes.js";
import { AssemblyAiSpeechToText } from "./infrastructure/ai/assembly_ai_speech_to_text.js";
import { FfmpegAudioConverter } from "./infrastructure/ai/ffmpeg_audio_converter.js";
import { BaileysMediaDownloader } from "./infrastructure/whatsapp/baileys_media_downloader.js";
import type { SocketProvider } from "./infrastructure/whatsapp/socket_provider.js";
import { VoiceNoteTranscriber } from "./infrastructure/whatsapp/voice_note_transcriber.js";
import type { VoiceNoteProblem } from "./domain/voice_note_problem.js";
import { type AiConfig, type AppConfig, type AppConfigProps } from "./config/app_config.js";
import {
  ASSISTANT_PARTIAL_FAILURE_TEXTS, ASSISTANT_PROMPTS, ASSISTANT_UNAVAILABLE_TEXTS, CUSTOMER_SPEAKER_TEXTS, FORWARD_TO_OWNER_TEXT,
  ownerPromiseSettings,
  UNKNOWN_CUSTOMER_NAME,
} from "./config/assistant_prompts.js";
import { TOOL_DEFINITIONS } from "./config/assistant_tools.js";
import { COMMAND_KEYWORDS } from "./config/command_keywords.js";
import { buildConnectionAlerts } from "./config/connection_alerts.js";
import { CURRENCY_ALIASES, CURRENCY_NAMES, CURRENCY_SYMBOLS, DISPLAY_LOCALE } from "./config/currencies.js";
import { DEBT_TEXTS } from "./config/debt_texts.js";
import { INTENT_KEYWORDS } from "./config/intent_keywords.js";
import { CUSTOMER_ORDER_TEXTS, MESSAGES } from "./config/messages.js";
import { CONFIRM_PAYMENTS_TEXTS, OWNER_TEXTS, PENDING_PAYMENTS_TEXTS } from "./config/owner_texts.js";
import { Intent } from "./domain/intent.js";
import { Currency } from "./domain/currency.js";
import { LedgerEntryKind } from "./domain/ledger_entry_kind.js";
import { MessageText } from "./domain/message_text.js";
import { OpenAiCompatibleChatModel } from "./infrastructure/ai/openai_compatible_chat_model.js";
import type { ChatModel } from "./application/agent/chat_model.js";
import { InMemoryEventBus } from "./infrastructure/events/in_memory_event_bus.js";
import { PinoLogger } from "./infrastructure/logging/pino_logger.js";
import { LogNotifier } from "./infrastructure/notifications/log_notifier.js";
import { TelegramNotifier } from "./infrastructure/notifications/telegram_notifier.js";
import { ConfiguredOwnerDirectory } from "./infrastructure/owners/configured_owner_directory.js";
import { FixedDelayPacer } from "./infrastructure/pacing/fixed_delay_pacer.js";
import { MigrationRunner } from "./infrastructure/postgres/migration_runner.js";
import { MediaFileStore } from "./infrastructure/files/media_file_store.js";
import { PostgresBankCatalog } from "./infrastructure/postgres/postgres_bank_catalog.js";
import { ensureBusiness } from "./infrastructure/postgres/reference_sql.js";
import { PostgresCustomerRepository } from "./infrastructure/postgres/postgres_customer_repository.js";
import { PostgresLedgerRepository } from "./infrastructure/postgres/postgres_ledger_repository.js";
import { PostgresMessageLog } from "./infrastructure/postgres/postgres_message_log.js";
import { PostgresPinnedDebtRepository } from "./infrastructure/postgres/postgres_pinned_debt_repository.js";
import { BaileysChatPinner } from "./infrastructure/whatsapp/baileys_chat_pinner.js";
import { BaileysConnection } from "./infrastructure/whatsapp/baileys_connection.js";
import { BaileysInboundListener } from "./infrastructure/whatsapp/baileys_inbound_listener.js";
import { BaileysLineIdentity } from "./infrastructure/whatsapp/baileys_line_identity.js";
import { BaileysMessageMapper } from "./infrastructure/whatsapp/baileys_message_mapper.js";
import { BaileysMessageRefCodec } from "./infrastructure/whatsapp/baileys_message_ref_codec.js";
import { BaileysMessageSender } from "./infrastructure/whatsapp/baileys_message_sender.js";
import { BaileysSocketFactory } from "./infrastructure/whatsapp/baileys_socket_factory.js";
import { BaileysWhatsAppDirectory } from "./infrastructure/whatsapp/baileys_whatsapp_directory.js";
import { DisconnectPolicy } from "./infrastructure/whatsapp/disconnect_policy.js";
import { ExponentialBackoff } from "./infrastructure/whatsapp/exponential_backoff.js";
import { TerminalQrPresenter } from "./infrastructure/whatsapp/terminal_qr_presenter.js";
import { ConnectionAlertWorker } from "./workers/connection_alert_worker.js";
import { DebtPinWorker } from "./workers/debt_pin_worker.js";
import { IncomingMessageWorker } from "./workers/incoming_message_worker.js";
import { PinRenewalWorker } from "./workers/pin_renewal_worker.js";
import { ReminderWorker } from "./workers/reminder_worker.js";
import { MessageBatcher, type MessageBatchSettings } from "./application/message_batcher.js";
import { LineHandoffSender } from "./application/debt/line_handoff_sender.js";
import { PIN_REFRESH_DELAY_SECONDS } from "./config/pins.js";
import { ReminderDispatcher } from "./application/reminders/reminder_dispatcher.js";
import { LocalClock } from "./application/reminders/local_clock.js";
import { ReminderTargetResolver } from "./application/reminders/reminder_target_resolver.js";
import type { ReminderRepository } from "./application/ports/reminder_repository.js";
import { ScheduleReminderTool } from "./application/agent/tools/schedule_reminder_tool.js";
import { CancelRemindersTool } from "./application/agent/tools/cancel_reminders_tool.js";
import { MessageCustomerTool } from "./application/agent/tools/message_customer_tool.js";
import { CancelSaleTool } from "./application/agent/tools/cancel_sale_tool.js";
import { GiveDiscountTool } from "./application/agent/tools/give_discount_tool.js";
import type { ItemizedSaleStore } from "./application/ports/itemized_sale_store.js";
import { OwnerPromiseGuard } from "./application/agent/owner_promise_guard.js";
import { CustomerSpeaker } from "./application/agent/customer_speaker.js";
import { AddProductMediaTool } from "./application/agent/tools/catalog/add_product_media_tool.js";
import { RemoveProductMediaTool } from "./application/agent/tools/catalog/remove_product_media_tool.js";
import { ShowProductMediaTool } from "./application/agent/tools/catalog/show_product_media_tool.js";
import { ListPaymentMethodsTool } from "./application/agent/tools/payment_methods/list_payment_methods_tool.js";
import { RemovePaymentMethodTool } from "./application/agent/tools/payment_methods/remove_payment_method_tool.js";
import { UpsertPaymentMethodTool } from "./application/agent/tools/payment_methods/upsert_payment_method_tool.js";
import type { PaymentMethodRepository } from "./application/ports/payment_method_repository.js";
import type { ProductMediaRepository } from "./application/ports/product_media_repository.js";
import { PostgresPaymentMethodRepository } from "./infrastructure/postgres/postgres_payment_method_repository.js";
import { PostgresProductMediaRepository } from "./infrastructure/postgres/postgres_product_media_repository.js";
import {
  MAX_MEDIA_PER_PRODUCT, PAYMENT_METHOD_KIND_NAMES, PAYMENT_METHODS_TEXTS, PRODUCT_MEDIA_CAPTION,
} from "./config/messages.js";
import { PaymentMethodsText } from "./application/payment_methods/payment_methods_text.js";
import { BankDirectory } from "./application/payment_methods/bank_directory.js";
import { ReminderRequester } from "./domain/reminder.js";
import { PostgresReminderRepository } from "./infrastructure/postgres/postgres_reminder_repository.js";
import { REMINDER_CHECK_SECONDS, REMINDER_POLICY, REMINDER_TEXTS } from "./config/reminders.js";

export interface Application {
  readonly events: EventBus;
  readonly logger: Logger;
  start(): Promise<void>;
  stop(): Promise<void>;
}

interface Repositories {
  readonly customers: CustomerRepository;
  readonly ledger: LedgerRepository;
}

interface CommandDeps extends Repositories {
  readonly settings: AppConfigProps;
  readonly payments: PaymentApplier;
  readonly money: MoneyFormatter;
  readonly debtTexts: DebtTextFormatter;
  readonly directory: WhatsAppDirectory;
  readonly events: EventBus;
}

const now = (): Date => new Date();

/** Composition root: el único lugar que elige y arma las implementaciones concretas. */
export function buildApplication(config: AppConfig): Application {
  const settings = config.props;
  const logger = new PinoLogger(pino({ level: settings.logLevel, base: { business: settings.businessId } }));
  const events = new InMemoryEventBus(logger);
  const pool = new pg.Pool({ connectionString: settings.databaseUrl, max: settings.databasePoolSize });
  const mediaFiles = new MediaFileStore(settings.mediaDir);
  // Se llena al arrancar, con la lista de bancos de la base.
  const banks = new BankDirectory();
  const repositories = {
    customers: new PostgresCustomerRepository(pool, settings.businessId),
    ledger: new PostgresLedgerRepository(pool, settings.businessId),
  };

  // Se suscribe antes que nadie a connection.lost: la alerta sale antes de que main.ts apague el proceso.
  new ConnectionAlertWorker(events, buildNotifier(settings, logger), buildConnectionAlerts(settings.businessName), logger)
    .start();

  // El listener necesita descargar audios por la conexión, y la conexión necesita al listener: se resuelve
  // con un proveedor que busca el socket recién cuando se usa.
  const lazySockets: SocketProvider = { getOpenSocket: () => connection.getOpenSocket() };
  const baileysLogger = pino({ level: settings.baileysLogLevel });
  const mapper = new BaileysMessageMapper(now);
  const voiceNotes = new VoiceNoteTranscriber(
    mapper,
    new BaileysMediaDownloader(lazySockets, baileysLogger),
    buildSpeechToText(settings),
    new TranscriptionHints(repositories.customers, transcriptionHints(settings)),
    { maxSeconds: settings.voiceNoteMaxSeconds, placeholder: UNREADABLE_VOICE_NOTE_PLACEHOLDER },
    logger,
  );
  const media = new BaileysMediaDownloader(lazySockets, baileysLogger);
  const mediaReaders = [
    new MediaReader(mapper, media, {
      kind: MediaKind.IMAGE,
      maxBytes: MAX_IMAGE_BYTES,
      noCaptionPlaceholder: IMAGE_WITHOUT_CAPTION,
      unreadablePlaceholder: UNREADABLE_IMAGE,
    }, logger),
    new MediaReader(mapper, media, {
      kind: MediaKind.VIDEO,
      maxBytes: MAX_VIDEO_BYTES,
      noCaptionPlaceholder: VIDEO_WITHOUT_CAPTION,
      unreadablePlaceholder: UNREADABLE_VIDEO,
    }, logger),
  ];
  const inbound = new BaileysInboundListener(mapper, events, logger, voiceNotes, mediaReaders);
  const connection = buildConnection(settings, inbound, baileysLogger, events, logger);
  const refs = new BaileysMessageRefCodec();
  const line = new BaileysLineIdentity(connection);
  const history = new PostgresMessageLog(pool, settings.businessId, line, now);
  // El servicio de saldos usa este; los demás, el que antes hace el traspaso de número (más abajo).
  const loggedSender = new LoggingMessageSender(new BaileysMessageSender(connection, refs), history, logger);
  const pacer = new FixedDelayPacer(settings.replyDelayMs);
  const debtTexts = buildDebtTexts(settings);

  const pinnedDebts = new PostgresPinnedDebtRepository(pool, settings.businessId);
  const pinService = new DebtPinService({
    ...repositories,
    pins: pinnedDebts,
    sender: loggedSender,
    pinner: new BaileysChatPinner(connection, refs),
    line,
    pacer,
    texts: debtTexts,
    now,
    logger,
  });
  const sender = new LineHandoffSender(loggedSender, repositories.customers, pinnedDebts, line,
    (customerId) => pinService.refresh(customerId), logger);
  const pinWorker = new DebtPinWorker(events, pinService, PIN_REFRESH_DELAY_SECONDS * 1000, logger);
  pinWorker.start();
  const renewal = new PinRenewalWorker(pinService, {
    renewAfterDays: settings.pinRenewAfterDays,
    checkEveryMinutes: settings.pinRenewalCheckMinutes,
    lineMigrationBatch: settings.lineMigrationBatch,
  }, logger);

  const exchangeRates = buildExchangeRates(settings);
  const converter = new CurrencyConverter(exchangeRates);
  const products = new PostgresProductRepository(pool, settings.businessId);
  const saleStore = new PostgresItemizedSaleStore(pool, settings.businessId);
  const itemizedSales = new ItemizedSaleService({
    products,
    store: saleStore,
    ledger: repositories.ledger,
    events,
    now,
    lowStockThreshold: settings.lowStockThreshold,
  });
  const money = new MoneyFormatter(CURRENCY_SYMBOLS, DISPLAY_LOCALE);
  const payments = new PaymentApplier({ ledger: repositories.ledger, converter, events, now });
  const reminders = new PostgresReminderRepository(pool, settings.businessId);
  const clock = new LocalClock(settings.timezone);
  const reminderWorker = new ReminderWorker(new ReminderDispatcher({
    reminders, customers: repositories.customers, ledger: repositories.ledger, converter, sender, money, clock,
    policy: REMINDER_POLICY, texts: REMINDER_TEXTS, ownerName: settings.ownerName, now, logger,
  }), REMINDER_CHECK_SECONDS, logger);
  const commandDeps = {
    ...repositories, settings, debtTexts, directory: new BaileysWhatsAppDirectory(connection), events, payments, money,
  };
  const ownerCommands = buildOwnerCommandSet(commandDeps);
  const owners = new ConfiguredOwnerDirectory(settings.owners);
  const scriptedReplies = new MessageRouter(owners, ownerCommands.service, buildCustomerReplies(settings));
  const replies = settings.ai
    ? buildAssistant(settings, settings.ai, {
      ...repositories, ownerCommands, owners, history, sender, debtTexts, fallback: scriptedReplies, logger,
      payments, money, converter, products, itemizedSales, saleStore, events, exchangeRates, reminders, clock,
      paymentMethods: new PostgresPaymentMethodRepository(pool, settings.businessId, PAYMENT_METHOD_KIND_NAMES),
      productMedia: new PostgresProductMediaRepository(pool, settings.businessId, mediaFiles, logger),
      banks,
      convertCurrency: new ConvertCurrencyTool(TOOL_DEFINITIONS.convertCurrency, {
        converter,
        money,
        currencyNames: CURRENCY_NAMES,
      }),
    })
    : scriptedReplies;
  if (!settings.ai) {
    logger.warn("LLM_BASE_URL is empty: the assistant only understands fixed commands");
  }
  if (!settings.speech) {
    logger.warn("ASSEMBLYAI_API_KEY is empty: voice notes get a 'please write it' reply");
  }
  if (!settings.ratesApi) {
    logger.warn("RATES_API_URL is empty: the assistant cannot convert currencies");
  }
  const voiceAwareReplies = new VoiceNoteProblemReplyBuilder(replies, voiceNoteProblemTexts(settings));
  const quotedReplies = new QuotingReplyBuilder(voiceAwareReplies, buildQuotePolicy(settings.replyQuoteMode, history));
  startIncomingMessages(events, quotedReplies, { sender, history, pacer, activity: new BaileysChatActivity(connection) },
    settings.messageBatch, logger);

  const migrations = new MigrationRunner(pool, settings.migrationsDir, logger);
  return {
    events,
    logger,
    async start() {
      if (settings.owners.length === 0) {
        logger.warn("OWNER_PHONES is empty: nobody can give commands to the assistant");
      }
      await migrations.run();
      await ensureBusiness(pool, settings.businessId);
      banks.load(await new PostgresBankCatalog(pool).load());
      await connection.start();
      renewal.start();
      reminderWorker.start();
    },
    async stop() {
      renewal.stop();
      reminderWorker.stop();
      pinWorker.stop();
      await connection.stop();
      await pool.end();
    },
  };
}

function buildConnection(
  settings: AppConfigProps,
  inbound: BaileysInboundListener,
  baileysLogger: Pino,
  events: EventBus,
  logger: Logger,
): BaileysConnection {
  return new BaileysConnection(settings.maxReconnectAttempts, {
    sockets: new BaileysSocketFactory(settings.authDir, baileysLogger),
    listeners: [inbound],
    qrPresenter: new TerminalQrPresenter(),
    backoff: new ExponentialBackoff({
      baseDelayMs: settings.reconnectBaseDelayMs,
      maxDelayMs: settings.reconnectMaxDelayMs,
    }),
    disconnects: new DisconnectPolicy(),
    events,
    logger,
  });
}

interface Delivery {
  readonly activity: ChatActivity;
  readonly sender: MessageSender;
  readonly history: MessageLog;
  readonly pacer: Pacer;
}

function startIncomingMessages(
  events: EventBus,
  replies: ReplyBuilder,
  delivery: Delivery,
  batch: MessageBatchSettings,
  logger: Logger,
): void {
  const typing = new TypingIndicator(delivery.activity, logger);
  const handler = new IncomingMessageHandler({ replies, ...delivery, typing, events, logger });
  new IncomingMessageWorker(events, new MessageBatcher(handler, batch, logger)).start();
}

// "en-CA" da AAAA-MM-DD; la zona horaria es la del comercio (un pago de las 11 PM es de ese día en Caracas).
function isoToday(timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(now());
}

function buildExchangeRates(settings: AppConfigProps): ExchangeRates {
  return settings.ratesApi ? new RatesApiClient(settings.ratesApi) : new DisabledExchangeRates();
}

function buildSpeechToText(settings: AppConfigProps): SpeechToText {
  if (!settings.speech) {
    return new DisabledSpeechToText();
  }
  const converter = new FfmpegAudioConverter(settings.speech.timeoutMs);
  return new AssemblyAiSpeechToText(new AssemblyAI({ apiKey: settings.speech.apiKey }), converter, {
    language: settings.speech.language,
    timeoutMs: settings.speech.timeoutMs,
  });
}

function transcriptionHints(settings: AppConfigProps): string[] {
  const persona = { assistant: settings.assistantName, business: settings.businessName, owner: settings.ownerName };
  return TRANSCRIPTION_HINT_TEMPLATES.map((template) => renderTemplate(template, persona));
}

function voiceNoteProblemTexts(settings: AppConfigProps): Record<VoiceNoteProblem, string> {
  const minutes = String(Math.max(1, Math.floor(settings.voiceNoteMaxSeconds / 60)));
  const entries = Object.entries(VOICE_NOTE_PROBLEM_TEXTS).map(([problem, text]) => [problem, renderTemplate(text, { minutes })]);
  return Object.fromEntries(entries) as Record<VoiceNoteProblem, string>;
}

function buildQuotePolicy(mode: QuoteMode, history: ConversationHistory): QuotePolicy {
  const policies: Record<QuoteMode, QuotePolicy> = {
    [QuoteMode.AUTO]: new AutoQuotePolicy(history),
    [QuoteMode.ALWAYS]: new AlwaysQuotePolicy(),
    [QuoteMode.NEVER]: new NeverQuotePolicy(),
  };
  return policies[mode];
}

function buildNotifier(settings: AppConfigProps, logger: Logger): Notifier {
  return settings.telegram ? new TelegramNotifier(settings.telegram) : new LogNotifier(logger);
}

function buildDebtTexts(settings: AppConfigProps): DebtTextFormatter {
  return new DebtTextFormatter({
    texts: DEBT_TEXTS,
    money: new MoneyFormatter(CURRENCY_SYMBOLS, DISPLAY_LOCALE),
    businessName: settings.businessName,
    assistantName: settings.assistantName,
    dates: new Intl.DateTimeFormat(DISPLAY_LOCALE, { timeZone: settings.timezone, dateStyle: "short" }),
  });
}

interface OwnerCommandSet {
  readonly service: OwnerCommandService;
  readonly runner: CommandRunner;
  readonly commands: ReadonlyMap<CommandName, OwnerCommand>;
}

function buildOwnerCommandSet(deps: CommandDeps): OwnerCommandSet {
  const finder = new CustomerFinder(deps.customers, OWNER_TEXTS.unknownCustomer);
  const entryDeps = {
    finder,
    amounts: new AmountParser(CURRENCY_ALIASES, deps.settings.defaultCurrency),
    ledger: deps.ledger,
    debtTexts: deps.debtTexts,
    events: deps.events,
    now,
  };
  const help = new HelpCommand(OWNER_TEXTS.help);
  const commands = new Map<CommandName, OwnerCommand>([
    [CommandName.REGISTER_CUSTOMER, new RegisterCustomerCommand({
      customers: deps.customers,
      directory: deps.directory,
      texts: OWNER_TEXTS,
      defaultCountryCode: deps.settings.countryCode,
    })],
    [CommandName.RECORD_SALE, new RecordEntryCommand(LedgerEntryKind.SALE, {
      usage: OWNER_TEXTS.usageRecordSale,
      recorded: OWNER_TEXTS.saleRecorded,
      alreadyRecorded: OWNER_TEXTS.entryAlreadyRecorded,
    }, entryDeps)],
    [CommandName.RECORD_PAYMENT, new RecordPaymentCommand({
      usage: OWNER_TEXTS.usageRecordPayment,
      recorded: OWNER_TEXTS.paymentRecorded,
      recordedConverted: OWNER_TEXTS.paymentRecordedConverted,
      alreadyRecorded: OWNER_TEXTS.entryAlreadyRecorded,
    }, { finder, amounts: entryDeps.amounts, payments: deps.payments, ledger: deps.ledger, debtTexts: deps.debtTexts, money: deps.money })],
    [CommandName.REVERSE_PAYMENT, new ReversePaymentCommand({
      usage: OWNER_TEXTS.usageReversePayment,
      notFound: OWNER_TEXTS.paymentNotFound,
      alreadyReversed: OWNER_TEXTS.paymentAlreadyReversed,
      reversedAndRestored: OWNER_TEXTS.paymentReversedAndRestored,
      reversed: OWNER_TEXTS.paymentReversed,
    }, { customers: deps.customers, ledger: deps.ledger, debtTexts: deps.debtTexts, money: deps.money, events: deps.events, now })],
    [CommandName.RESTORE_PAYMENT, new RestorePaymentCommand({
      usage: OWNER_TEXTS.usageRestorePayment,
      notFound: OWNER_TEXTS.paymentNotFound,
      notReversed: OWNER_TEXTS.paymentNotReversed,
      alreadyRestored: OWNER_TEXTS.paymentAlreadyRestored,
      restored: OWNER_TEXTS.paymentRestored,
    }, { customers: deps.customers, ledger: deps.ledger, debtTexts: deps.debtTexts, money: deps.money, events: deps.events, now })],
    [CommandName.CONFIRM_PAYMENTS, new ConfirmPaymentsCommand(CONFIRM_PAYMENTS_TEXTS,
      { ledger: deps.ledger, customers: deps.customers, money: deps.money, now })],
    [CommandName.PENDING_PAYMENTS, new PendingPaymentsCommand(PENDING_PAYMENTS_TEXTS, deps.ledger, deps.customers, deps.money)],
    [CommandName.SHOW_DEBT, new ShowDebtCommand(OWNER_TEXTS.usageShowDebt, finder, deps.ledger, deps.debtTexts)],
    [CommandName.LIST_DEBTS, new ListDebtsCommand(deps.customers, deps.ledger, deps.debtTexts, OWNER_TEXTS)],
    [CommandName.HELP, help],
  ]);
  const runner = new CommandRunner(OWNER_TEXTS.invalidInput);
  const service = new OwnerCommandService(new CommandParser(COMMAND_KEYWORDS), commands, help, runner);
  return { service, runner, commands };
}

interface AssistantDeps extends Repositories {
  readonly paymentMethods: PaymentMethodRepository;
  readonly productMedia: ProductMediaRepository;
  readonly banks: BankDirectory;
  readonly reminders: ReminderRepository;
  readonly clock: LocalClock;
  readonly converter: CurrencyConverter;
  readonly exchangeRates: ExchangeRates;
  readonly products: ProductRepository;
  readonly itemizedSales: ItemizedSaleService;
  readonly saleStore: ItemizedSaleStore;
  readonly events: EventBus;
  readonly payments: PaymentApplier;
  readonly money: MoneyFormatter;
  // Solo consulta: la comparten la dueña y los clientes.
  readonly convertCurrency: ConvertCurrencyTool;
  readonly ownerCommands: OwnerCommandSet;
  readonly owners: OwnerDirectory;
  readonly history: ConversationHistory;
  readonly sender: MessageSender;
  readonly debtTexts: DebtTextFormatter;
  readonly fallback: ReplyBuilder;
  readonly logger: Logger;
}

// Un solo cliente: LLM decide el proveedor y el modelo detrás de su endpoint compatible con OpenAI.
function buildChatModel(ai: AiConfig, logger: Logger): ChatModel {
  logger.info("AI provider", { provider: "llm", model: ai.model, baseUrl: ai.baseUrl });
  return new OpenAiCompatibleChatModel({
    baseUrl: ai.baseUrl, apiKey: ai.apiKey, model: ai.model,
    timeoutMs: ai.timeoutMs, retryAttempts: ai.retryAttempts,
  }, logger);
}

function buildAssistant(settings: AppConfigProps, ai: AiConfig, deps: AssistantDeps): AssistantReplyBuilder {
  const persona = {
    assistant: settings.assistantName,
    business: settings.businessName,
    owner: settings.ownerName,
    currency: settings.defaultCurrency,
  };
  const dates = new Intl.DateTimeFormat(DISPLAY_LOCALE, { timeZone: settings.timezone, dateStyle: "full", timeStyle: "short" });
  const commandParser = new CommandParser(COMMAND_KEYWORDS);
  return new AssistantReplyBuilder({
    model: buildChatModel(ai, deps.logger),
    owners: deps.owners,
    ownerTools: new ToolBoxFactory(buildOwnerTools(settings, deps)),
    customerTools: new ToolBoxFactory(buildCustomerTools(settings, ai, deps)),
    prompts: {
      owner: renderTemplate(ASSISTANT_PROMPTS.owner, persona),
      customer: renderTemplate(ASSISTANT_PROMPTS.customer, persona),
      todayLine: ASSISTANT_PROMPTS.todayLine,
      ownerSpeakerLine: renderTemplate(ASSISTANT_PROMPTS.ownerSpeakerLine, persona),
      delegateSpeakerLine: renderTemplate(ASSISTANT_PROMPTS.delegateSpeakerLine, persona),
      quotedMessage: ASSISTANT_PROMPTS.quotedMessage,
      voiceNote: ASSISTANT_PROMPTS.voiceNote,
      videoAttached: ASSISTANT_PROMPTS.videoAttached,
    },
    ownerName: settings.ownerName,
    history: deps.history,
    window: { maxMessages: ai.historyMessages, maxAgeHours: ai.historyHours },
    fallback: deps.fallback,
    // Sin modelo, la dueña igual puede usar los comandos de texto; lo demás recibe "repítemelo en un momento".
    worksWithoutModel: (message, isOwner) => isOwner && commandParser.parse(message.text) !== null,
    unavailableTexts: ASSISTANT_UNAVAILABLE_TEXTS,
    partialFailureTexts: {
      owner: ASSISTANT_PARTIAL_FAILURE_TEXTS.owner,
      customer: renderTemplate(ASSISTANT_PARTIAL_FAILURE_TEXTS.customer, persona),
    },
    today: () => dates.format(now()),
    now,
    logger: deps.logger,
    ownerPromises: new OwnerPromiseGuard(ownerPromiseSettings(settings.ownerName), deps.logger),
    customerSpeaker: new CustomerSpeaker(deps.customers, CUSTOMER_SPEAKER_TEXTS),
  });
}

function buildOwnerTools(settings: AppConfigProps, deps: AssistantDeps): AgentTool[] {
  const { commands, runner } = deps.ownerCommands;
  const command = (name: CommandName): OwnerCommand => {
    const found = commands.get(name);
    if (!found) {
      throw new Error(`Missing command ${name}`);
    }
    return found;
  };
  const entryArgs = (args: Readonly<Record<string, unknown>>) => [
    textArg(args, "nickname"),
    textArg(args, "amount"),
    textArg(args, "currency"),
    ...textArg(args, "description").split(" ").filter(Boolean),
  ];
  return [
    new CommandTool(TOOL_DEFINITIONS.registerCustomer, true, command(CommandName.REGISTER_CUSTOMER), runner,
      (args) => [textArg(args, "phone"), textArg(args, "nickname")]),
    new CommandTool(TOOL_DEFINITIONS.recordSale, true, command(CommandName.RECORD_SALE), runner, entryArgs),
    new RecordPaymentTool(TOOL_DEFINITIONS.recordPayment, command(CommandName.RECORD_PAYMENT) as RecordPaymentCommand,
      new CustomerFinder(deps.customers, OWNER_TEXTS.unknownCustomer), new Set(Object.values(Currency))),
    new CommandTool(TOOL_DEFINITIONS.customerBalance, false, command(CommandName.SHOW_DEBT), runner,
      (args) => [textArg(args, "nickname")]),
    new CommandTool(TOOL_DEFINITIONS.listDebts, false, command(CommandName.LIST_DEBTS), runner, () => []),
    new CommandTool(TOOL_DEFINITIONS.reversePayment, true, command(CommandName.REVERSE_PAYMENT), runner,
      (args) => [textArg(args, "reference")]),
    new CommandTool(TOOL_DEFINITIONS.restorePayment, true, command(CommandName.RESTORE_PAYMENT), runner,
      (args) => [textArg(args, "reference")]),
    new CommandTool(TOOL_DEFINITIONS.pendingPayments, false, command(CommandName.PENDING_PAYMENTS), runner, () => []),
    new CommandTool(TOOL_DEFINITIONS.confirmPayments, true, command(CommandName.CONFIRM_PAYMENTS), runner,
      (args) => args.all === true ? ["todos"] : stringList(args.references)),
    new ListCustomersTool(TOOL_DEFINITIONS.listCustomers, deps.customers),
    deps.convertCurrency,
    ...buildCatalogOwnerTools(settings, deps),
    ...reminderTools(settings, deps, ReminderRequester.OWNER),
    new MessageCustomerTool(TOOL_DEFINITIONS.messageCustomer,
      new CustomerFinder(deps.customers, OWNER_TEXTS.unknownCustomer), deps.sender),
  ];
}

function buildCatalogOwnerTools(settings: AppConfigProps, deps: AssistantDeps): AgentTool[] {
  const formatting = { money: deps.money, currencyNames: CURRENCY_NAMES };
  return [
    new UpsertProductTool(TOOL_DEFINITIONS.upsertProduct, deps.products, settings.defaultCurrency, formatting),
    new StockTool(TOOL_DEFINITIONS.restockProduct, StockAction.RESTOCK, deps.products),
    new StockTool(TOOL_DEFINITIONS.countStock, StockAction.COUNT, deps.products),
    new RemoveProductTool(TOOL_DEFINITIONS.removeProduct, deps.products),
    new ListProductsTool(TOOL_DEFINITIONS.listProducts, deps.products, formatting, deps.productMedia),
    new CancelSaleTool(TOOL_DEFINITIONS.cancelSale, {
      finder: new CustomerFinder(deps.customers, OWNER_TEXTS.unknownCustomer), ledger: deps.ledger, store: deps.saleStore,
      events: deps.events, debtTexts: deps.debtTexts, money: deps.money, now,
    }),
    new GiveDiscountTool(TOOL_DEFINITIONS.giveDiscount, {
      finder: new CustomerFinder(deps.customers, OWNER_TEXTS.unknownCustomer), ledger: deps.ledger, events: deps.events,
      debtTexts: deps.debtTexts, money: deps.money, currencies: new Set(Object.values(Currency)), now,
    }),
    new AddProductMediaTool(TOOL_DEFINITIONS.addProductMedia, deps.products, deps.productMedia, MAX_MEDIA_PER_PRODUCT, now),
    new RemoveProductMediaTool(TOOL_DEFINITIONS.removeProductMedia, deps.products, deps.productMedia),
    showProductMedia(deps),
    new UpsertPaymentMethodTool(TOOL_DEFINITIONS.upsertPaymentMethod, deps.paymentMethods, PAYMENT_METHOD_KIND_NAMES,
      paymentMethodsText(), deps.banks),
    new RemovePaymentMethodTool(TOOL_DEFINITIONS.removePaymentMethod, deps.paymentMethods, PAYMENT_METHOD_KIND_NAMES),
    new ListPaymentMethodsTool(TOOL_DEFINITIONS.listPaymentMethods, deps.paymentMethods, paymentMethodsText()),
    new ProductSaleTool(TOOL_DEFINITIONS.recordProductSale, deps.itemizedSales,
      new CustomerFinder(deps.customers, OWNER_TEXTS.unknownCustomer), deps.products, deps.debtTexts, formatting),
  ];
}

// Los clientes solo consultan lo suyo, compran lo que hay en stock, anotan sus pagos (por confirmar) y le avisan a la dueña.
function buildCustomerTools(settings: AppConfigProps, ai: AiConfig, deps: AssistantDeps): AgentTool[] {
  return [
    new MyBalanceTool(TOOL_DEFINITIONS.myBalance, deps.customers, deps.ledger, deps.money, CURRENCY_NAMES, deps.converter),
    deps.convertCurrency,
    new CustomerCatalogTool(TOOL_DEFINITIONS.customerCatalog, deps.products, deps.exchangeRates,
      { money: deps.money, currencyNames: CURRENCY_NAMES }, settings.lowStockThreshold, deps.productMedia),
    showProductMedia(deps),
    new ListPaymentMethodsTool(TOOL_DEFINITIONS.listPaymentMethods, deps.paymentMethods, paymentMethodsText()),
    new CustomerOrderTool(TOOL_DEFINITIONS.orderProducts, {
      sales: deps.itemizedSales,
      products: deps.products,
      customers: deps.customers,
      sender: deps.sender,
      owners: settings.owners.map((owner) => owner.phone),
      debtTexts: deps.debtTexts,
      formatting: { money: deps.money, currencyNames: CURRENCY_NAMES },
      texts: CUSTOMER_ORDER_TEXTS,
      now,
    }),
    ...customerPaymentTools(settings, deps),
    ...reminderTools(settings, deps, ReminderRequester.CUSTOMER),
    new ForwardToOwnerTool(TOOL_DEFINITIONS.forwardToOwner, {
      owners: settings.owners.map((owner) => owner.phone),
      template: FORWARD_TO_OWNER_TEXT,
      unknownName: UNKNOWN_CUSTOMER_NAME,
      cooldownMinutes: ai.forwardCooldownMinutes,
    }, deps.customers, deps.sender, now),
  ];
}

// Lo que dice el cliente vale hasta que la dueña diga lo contrario: con comprobante o solo con su palabra.
function customerPaymentTools(settings: AppConfigProps, deps: AssistantDeps): AgentTool[] {
  const shared = {
    customers: deps.customers,
    ledger: deps.ledger,
    payments: deps.payments,
    sender: deps.sender,
    owners: settings.owners.map((owner) => owner.phone),
    debtTexts: deps.debtTexts,
    money: deps.money,
    currencyNames: CURRENCY_NAMES,
    today: () => isoToday(settings.timezone),
    maxAgeDays: RECEIPT_MAX_AGE_DAYS,
    paidInFullPhrases: PAID_IN_FULL_PHRASES,
  };
  return [
    new CustomerPaymentTool(TOOL_DEFINITIONS.registerReceiptPayment, PaymentEvidence.RECEIPT,
      { ...shared, texts: RECEIPT_TEXTS }),
    new CustomerPaymentTool(TOOL_DEFINITIONS.reportPayment, PaymentEvidence.CUSTOMER_WORD,
      { ...shared, texts: CUSTOMER_WORD_PAYMENT_TEXTS }),
  ];
}

// El cliente, avisos para sí mismo; la dueña, para un cliente o para ella.
function reminderTools(settings: AppConfigProps, deps: AssistantDeps, requestedBy: ReminderRequester): AgentTool[] {
  const isOwner = requestedBy === ReminderRequester.OWNER;
  const targets = new ReminderTargetResolver(deps.customers, new CustomerFinder(deps.customers, OWNER_TEXTS.unknownCustomer));
  const when = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
    timeZone: settings.timezone, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit",
  });
  return [
    new ScheduleReminderTool(isOwner ? TOOL_DEFINITIONS.ownerReminder : TOOL_DEFINITIONS.customerReminder, requestedBy, {
      reminders: deps.reminders, targets, clock: deps.clock, policy: REMINDER_POLICY,
      describe: (instant) => when.format(instant), now,
    }),
    new CancelRemindersTool(isOwner ? TOOL_DEFINITIONS.cancelOwnerReminders : TOOL_DEFINITIONS.cancelCustomerReminders,
      requestedBy, deps.reminders, targets, now),
  ];
}

function paymentMethodsText(): PaymentMethodsText {
  return new PaymentMethodsText(PAYMENT_METHODS_TEXTS, CURRENCY_NAMES);
}

function showProductMedia(deps: AssistantDeps): AgentTool {
  return new ShowProductMediaTool(TOOL_DEFINITIONS.showProductMedia, deps.products, deps.productMedia, deps.sender,
    { money: deps.money, currencyNames: CURRENCY_NAMES }, PRODUCT_MEDIA_CAPTION, now);
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : [];
}

function buildCustomerReplies(settings: AppConfigProps): ReplyService {
  const persona = { assistant: settings.assistantName, business: settings.businessName };
  const reply = (template: string) => new TemplateReply(MessageText.from(renderTemplate(template, persona)));
  return new ReplyService(
    new KeywordIntentClassifier(INTENT_KEYWORDS),
    new Map([
      [Intent.GREETING, reply(MESSAGES.greeting)],
      [Intent.HELP, reply(MESSAGES.help)],
    ]),
    reply(MESSAGES.fallback),
  );
}
