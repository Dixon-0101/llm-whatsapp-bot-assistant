import { CustomerOrderTool } from "../../src/application/agent/tools/catalog/customer_order_tool.js";
import { CustomerCatalogTool } from "../../src/application/agent/tools/catalog/customer_catalog_tool.js";
import { ListProductsTool } from "../../src/application/agent/tools/catalog/list_products_tool.js";
import { ProductSaleTool } from "../../src/application/agent/tools/catalog/product_sale_tool.js";
import { RemoveProductTool } from "../../src/application/agent/tools/catalog/remove_product_tool.js";
import { StockAction, StockTool } from "../../src/application/agent/tools/catalog/stock_tool.js";
import { UpsertProductTool } from "../../src/application/agent/tools/catalog/upsert_product_tool.js";
import type { AgentTool } from "../../src/application/agent/agent_tool.js";
import { ItemizedSaleService } from "../../src/application/catalog/itemized_sale_service.js";
import { CustomerFinder } from "../../src/application/commands/customer_finder.js";
import { TOOL_DEFINITIONS } from "../../src/config/assistant_tools.js";
import { CURRENCY_NAMES } from "../../src/config/currencies.js";
import { CUSTOMER_ORDER_TEXTS } from "../../src/config/messages.js";
import { OWNER_TEXTS } from "../../src/config/owner_texts.js";
import { PhoneNumber } from "../../src/domain/phone_number.js";
import { RecordingMessageSender } from "../fakes/recording_message_sender.js";
import { Currency } from "../../src/domain/currency.js";
import { FixedExchangeRates } from "../fakes/fixed_exchange_rates.js";
import { InMemoryItemizedSaleStore } from "../fakes/in_memory_itemized_sale_store.js";
import { InMemoryProductRepository } from "../fakes/in_memory_product_repository.js";
import { makeDebtTexts, TEST_NOW } from "./debt_fixtures_clock.js";
import { makeIncomingMessage } from "./make_incoming_message.js";
import { buildOwnerHarness, OWNER_PHONE } from "./owner_harness.js";

export const LOW_STOCK = 3;
export const CUSTOMER_PHONE = "584241112233";

/** Catálogo, ventas por productos y sus herramientas, en memoria. */
export async function buildCatalogHarness(rates = new FixedExchangeRates()) {
  const owner = buildOwnerHarness(rates);
  await owner.say("cliente 04241112233 Maria");
  const products = new InMemoryProductRepository();
  const store = new InMemoryItemizedSaleStore(owner.ledger, products);
  let ids = 0;
  const sales = new ItemizedSaleService({
    products, store, ledger: owner.ledger, events: owner.events, now: () => TEST_NOW,
    lowStockThreshold: LOW_STOCK, newId: () => `sale-${++ids}`,
  });
  const formatting = { money: owner.money, currencyNames: CURRENCY_NAMES };
  const sender = new RecordingMessageSender();
  const tools = {
    upsert: new UpsertProductTool(TOOL_DEFINITIONS.upsertProduct, products, Currency.USD, formatting, () => `product-${++ids}`),
    restock: new StockTool(TOOL_DEFINITIONS.restockProduct, StockAction.RESTOCK, products),
    count: new StockTool(TOOL_DEFINITIONS.countStock, StockAction.COUNT, products),
    remove: new RemoveProductTool(TOOL_DEFINITIONS.removeProduct, products),
    list: new ListProductsTool(TOOL_DEFINITIONS.listProducts, products, formatting),
    sale: new ProductSaleTool(TOOL_DEFINITIONS.recordProductSale, sales,
      new CustomerFinder(owner.customers, OWNER_TEXTS.unknownCustomer), products, makeDebtTexts(), formatting),
    catalog: new CustomerCatalogTool(TOOL_DEFINITIONS.customerCatalog, products, rates, formatting, LOW_STOCK),
    order: new CustomerOrderTool(TOOL_DEFINITIONS.orderProducts, {
      sales, products, customers: owner.customers, sender, owners: [PhoneNumber.fromInternational(OWNER_PHONE)],
      debtTexts: makeDebtTexts(), formatting, texts: CUSTOMER_ORDER_TEXTS, now: () => TEST_NOW,
    }),
  };
  let operations = 0;
  const run = (tool: AgentTool, args: Record<string, unknown> = {}, operationId?: string) => {
    const message = makeIncomingMessage("x", "M", OWNER_PHONE);
    return tool.execute(args, { message, nextOperationId: () => operationId ?? `op-${++operations}` });
  };
  // Como cliente (Maria, o quien escriba desde `phone`).
  const buy = (args: Record<string, unknown>, phone = CUSTOMER_PHONE) => {
    const message = makeIncomingMessage("anótame", `C-${++operations}`, phone);
    return tools.order.execute(args, { message, nextOperationId: () => `op-${++operations}` });
  };
  return { ...owner, products, store, sales, tools, run, buy, sender, rates };
}
