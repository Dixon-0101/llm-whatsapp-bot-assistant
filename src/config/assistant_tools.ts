import type { ToolDefinition } from "../application/agent/tool_definition.js";

const NICKNAME = {
  type: "string",
  description: "Customer nickname exactly as registered (one word). Use list_customers if unsure.",
};
const AMOUNT = {
  type: "string",
  description:
    "Total MONEY charged or paid, as the owner wrote it (digits and separators, e.g. \"15\", \"15,50\", \"1.500\"). " +
    "Never a quantity of items: if the owner only gave units, ask for the price first.",
};
const CURRENCY = {
  type: "string",
  enum: ["USD", "VES", "EUR"],
  description: "USD (dólares), VES (bolívares) or EUR (euros).",
};

const WHEN = {
  in_minutes: { type: "integer", description: "For relative times («dentro de 5 minutos», «en una hora» → 60). Omit date and time then." },
  date: { type: "string", description: "Local date YYYY-MM-DD (use today's date from the prompt to resolve «mañana», «el lunes»)." },
  time: { type: "string", description: "Local time HH:MM, 24h. «temprano/tempranito» → 07:30, «en la mañana» → 09:00, «mediodía» → 12:00, «en la tarde» → 15:00, «en la noche» → 19:00." },
};
const TOPIC = { type: "string", description: "What to remind, short, in Spanish, as an infinitive phrase (e.g. \"pagar los productos\")." };
const ABOUT_DEBT = { type: "boolean", description: "true if it is about paying / their balance: the message will show their balance (also in bolívares)." };

/** Lo que el modelo ve de cada herramienta. Los nombres son código (inglés). */
export const TOOL_DEFINITIONS = {
  registerCustomer: {
    name: "register_customer",
    description: "Register a new customer of the business with their WhatsApp phone and a one-word nickname.",
    parameters: {
      type: "object",
      properties: {
        phone: { type: "string", description: "Customer phone, any format (e.g. 0412-1234567)." },
        nickname: { type: "string", description: "One-word nickname the owner will use for this customer." },
      },
      required: ["phone", "nickname"],
    },
  },
  recordSale: {
    name: "record_sale",
    description: "Record ONE sale to a customer (increases what they owe). Call once per sale.",
    parameters: {
      type: "object",
      properties: {
        nickname: NICKNAME,
        amount: AMOUNT,
        currency: CURRENCY,
        description: { type: "string", description: "Optional: what was sold." },
      },
      required: ["nickname", "amount", "currency"],
    },
  },
  recordPayment: {
    name: "record_payment",
    description:
      "Record ONE payment from a customer (a payment in bolívares to a dollar debt is converted with the BCV rate " +
      "of the payment day). If the owner confirms a payment a customer reported, include its bank reference. " +
      "Call once per payment.",
    parameters: {
      type: "object",
      properties: {
        nickname: NICKNAME,
        amount: AMOUNT,
        currency: CURRENCY,
        reference: { type: "string", description: "Optional: bank reference of the payment (e.g. 7249)." },
        paid_on: { type: "string", description: "Optional: payment date YYYY-MM-DD if it was not today." },
      },
      required: ["nickname", "amount", "currency"],
    },
  },
  customerBalance: {
    name: "get_customer_balance",
    description: "Get how much one customer owes, per currency.",
    parameters: { type: "object", properties: { nickname: NICKNAME }, required: ["nickname"] },
  },
  listDebts: {
    name: "list_debts",
    description: "Total owed to the business per currency, and every customer who owes something.",
    parameters: { type: "object", properties: {} },
  },
  listCustomers: {
    name: "list_customers",
    description: "List registered customers (nickname and last phone digits). Use it to find who the owner means.",
    parameters: { type: "object", properties: {} },
  },
  myBalance: {
    name: "get_my_balance",
    description: "How much the person writing right now OWES the business (debt), and any credit in their favor (identified by their phone). Takes no parameters.",
    parameters: { type: "object", properties: {} },
  },
  convertCurrency: {
    name: "convert_currency",
    description:
      "Convert an amount between USD, VES (bolívares) and EUR with the official BCV rate in force today. " +
      "Always use it instead of computing a rate yourself.",
    parameters: {
      type: "object",
      properties: {
        amount: { ...AMOUNT, description: "Amount to convert, digits and separators, e.g. \"8\" or \"8,50\"." },
        from: CURRENCY,
        to: CURRENCY,
      },
      required: ["amount", "from", "to"],
    },
  },
  registerReceiptPayment: {
    name: "register_payment_receipt",
    description:
      "Record the customer's payment from the receipt IMAGE in this message (Pago Móvil, transfer…). " +
      "Use ONLY the data printed on the image, never amounts from the text. Call once per receipt.",
    parameters: {
      type: "object",
      properties: {
        amount: { ...AMOUNT, description: "Amount exactly as printed on the receipt, e.g. \"400,00\"." },
        currency: { ...CURRENCY, description: "Currency of the receipt: Bs/Bs.S → VES, $ → USD, € → EUR." },
        reference: { type: "string", description: "Reference / operation number printed on the receipt." },
        paid_on: { type: "string", description: "Payment date on the receipt, YYYY-MM-DD." },
        bank: { type: "string", description: "Optional: issuing bank or method (e.g. \"Banesco, Pago Móvil\")." },
      },
      required: ["amount", "currency", "reference", "paid_on"],
    },
  },
  reportPayment: {
    name: "report_payment",
    description:
      "Record a payment the customer SAYS they made, without a receipt image (Pago Móvil, transfer…). Their word " +
      "counts: it is recorded now and the owner later confirms or cancels it. Call it only when the customer has " +
      "given the reference AND the amount (or said they paid everything); otherwise ask first.",
    parameters: {
      type: "object",
      properties: {
        amount: {
          type: "string",
          description: "The amount the customer said, digits as written (e.g. \"4800\" for «4800 bs»), or \"todo\" if they " +
            "said they paid ALL they owe («todo», «lo que debía», «por ese monto» right after you told them their balance). " +
            "Never take digits from the balance yourself: «ya hice el pago» alone has no amount.",
        },
        currency: { ...CURRENCY, description: "Currency of the amount (Pago Móvil / transfer to a Venezuelan bank → VES)." },
        reference: { type: "string", description: "Payment reference the customer gave (at least 4 digits)." },
        paid_on: { type: "string", description: "Optional payment date YYYY-MM-DD; default today." },
        bank: { type: "string", description: "Optional: bank or method the customer mentioned." },
      },
      required: ["amount", "reference"],
    },
  },
  pendingPayments: {
    name: "pending_payments",
    description: "List payments customers recorded (receipt or their word) that the owner has not confirmed nor cancelled. Owner only.",
    parameters: { type: "object", properties: {} },
  },
  confirmPayments: {
    name: "confirm_payments",
    description:
      "Mark customer payments as confirmed (they arrived), by reference or its last 4+ digits, or all pending ones. " +
      "Payments that did NOT arrive are cancelled with reverse_payment instead. Owner only.",
    parameters: {
      type: "object",
      properties: {
        references: { type: "array", items: { type: "string" }, description: "References (or their last digits) that arrived." },
        all: { type: "boolean", description: "true to confirm every pending payment." },
      },
    },
  },
  reversePayment: {
    name: "reverse_payment",
    description: "Cancel a payment that did not arrive (e.g. a fake receipt), by its bank reference. Owner only.",
    parameters: {
      type: "object",
      properties: { reference: { type: "string", description: "The payment reference to cancel." } },
      required: ["reference"],
    },
  },
  restorePayment: {
    name: "restore_payment",
    description:
      "Undo a payment cancellation made by mistake, by its bank reference: the payment counts again. " +
      "Use it instead of recording a new payment when the owner says a cancellation was wrong. Owner only.",
    parameters: {
      type: "object",
      properties: { reference: { type: "string", description: "Reference of the cancelled payment." } },
      required: ["reference"],
    },
  },
  upsertProduct: {
    name: "upsert_product",
    description:
      "Add a product to the catalog or change its price or description (reactivates a removed one). Optionally set " +
      "its exact stock. For a list of products, call it once per product. To add only a description, omit the price.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "Product name as the owner says it (e.g. \"Cuadernos\")." },
        price: { ...AMOUNT, description: "Unit price, e.g. \"1,50\"." },
        currency: { ...CURRENCY, description: "Price currency; omit to use the business currency." },
        stock: { type: "integer", description: "Optional: units available now. Omit for made-to-order products." },
        description: { type: "string", description: "Optional: what the product is, in the owner's words (ingredients, size…). Never write it yourself." },
        wholesale_price: { ...AMOUNT, description: "Optional wholesale unit price (same currency), charged automatically from wholesale_min_quantity units." },
        wholesale_min_quantity: { type: "integer", description: "Minimum units for the wholesale price (at least 2)." },
        remove_wholesale: { type: "boolean", description: "true to remove the wholesale price." },
      },
      required: ["name"],
    },
  },
  restockProduct: {
    name: "restock_product",
    description: "Add units that arrived or were made (e.g. \"llegaron 10 tortas\").",
    parameters: {
      type: "object",
      properties: { name: { type: "string" }, quantity: { type: "integer", description: "Units to add." } },
      required: ["name", "quantity"],
    },
  },
  countStock: {
    name: "set_product_stock",
    description: "Set the exact units in stock after counting (e.g. \"quedan 5\"), or untracked=true for no stock control.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        quantity: { type: "integer", description: "Exact units available." },
        untracked: { type: "boolean", description: "true: stop tracking stock (made to order)." },
      },
      required: ["name"],
    },
  },
  removeProduct: {
    name: "remove_product",
    description: "Remove a product from the catalog (old sales keep it).",
    parameters: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
  },
  listProducts: {
    name: "list_products",
    description: "The catalog with prices and exact stock (owner).",
    parameters: { type: "object", properties: {} },
  },
  recordProductSale: {
    name: "record_product_sale",
    description:
      "Record a sale of catalog products: the code computes the total from catalog prices and deducts stock. " +
      "Use it when the products are in the catalog; use record_sale only for amounts outside the catalog.",
    parameters: {
      type: "object",
      properties: {
        nickname: NICKNAME,
        items: {
          type: "array",
          description: "Products sold and how many of each.",
          items: {
            type: "object",
            properties: {
              product: { type: "string", description: "Product name as in the catalog." },
              quantity: { type: "integer", description: "Units sold (at least 1)." },
            },
            required: ["product", "quantity"],
          },
        },
        note: { type: "string", description: "Optional note." },
      },
      required: ["nickname", "items"],
    },
  },
  customerCatalog: {
    name: "get_catalog",
    description: "Products of the business with their price (and in bolívares) and availability.",
    parameters: { type: "object", properties: {} },
  },
  orderProducts: {
    name: "order_products",
    description:
      "The customer buys catalog products that are in stock: they are recorded on THEIR account right away (the code " +
      "computes the total and deducts stock) and the owner is notified. Use exact catalog names. Only after the " +
      "customer clearly asked for specific products and quantities.",
    parameters: {
      type: "object",
      properties: {
        items: {
          type: "array",
          description: "Products and how many of each.",
          items: {
            type: "object",
            properties: {
              product: { type: "string", description: "Product name as in the catalog." },
              quantity: { type: "integer", description: "Units (at least 1)." },
            },
            required: ["product", "quantity"],
          },
        },
        note: { type: "string", description: "Only if they said something about delivery or payment, in Spanish (e.g. \"se las llevan en la tarde; paga en la quincena\"). Do not repeat the items." },
      },
      required: ["items"],
    },
  },
  customerReminder: {
    name: "schedule_reminder",
    description:
      "Schedule a WhatsApp message to THIS customer at a later time, when they ask to be reminded or written to " +
      "later («avísame mañana temprano», «escríbeme en 5 minutos con el monto en bs»). Never promise to write later without calling it.",
    parameters: {
      type: "object",
      properties: { ...WHEN, topic: TOPIC, about_debt: ABOUT_DEBT },
      required: ["topic"],
    },
  },
  ownerReminder: {
    name: "schedule_reminder",
    description:
      "Schedule a WhatsApp message at a later time: to a customer when the owner says to notify / remind them " +
      "(«avísale a María el lunes que me debe»), or to the owner herself if no nickname («recuérdame…»).",
    parameters: {
      type: "object",
      properties: {
        nickname: { ...NICKNAME, description: "Customer to notify. Omit to remind the owner herself." },
        ...WHEN, topic: TOPIC, about_debt: ABOUT_DEBT,
      },
      required: ["topic"],
    },
  },
  cancelSale: {
    name: "cancel_sale",
    description:
      "Cancel a customer's sale (a mistake, a returned order): their debt goes down by that amount and, if it was " +
      "a sale of catalog products, the units go back to stock. Without sale_id, if there are several it lists them. Owner only.",
    parameters: {
      type: "object",
      properties: {
        nickname: NICKNAME,
        sale_id: { type: "string", description: "Id from the list, or \"last\" for the most recent sale." },
      },
      required: ["nickname"],
    },
  },
  giveDiscount: {
    name: "give_discount",
    description:
      "Give a customer a discount: lowers their debt by that amount (never below zero). Use it for agreed price " +
      "reductions or corrections, e.g. «descuéntale 12,50 € a Marta, era al mayor». Owner only.",
    parameters: {
      type: "object",
      properties: {
        nickname: NICKNAME,
        amount: { ...AMOUNT, description: "Discount amount, e.g. \"12,50\"." },
        currency: { ...CURRENCY, description: "Omit if the customer owes in only one currency." },
        reason: { type: "string", description: "Optional short reason in Spanish (e.g. \"precio al mayor\")." },
      },
      required: ["nickname", "amount"],
    },
  },
  messageCustomer: {
    name: "message_customer",
    description:
      "Send a WhatsApp message now to a customer, when the owner asks you to tell or ask them something " +
      "(«pregúntale si las va a querer», «dile que ya están listas»). Write it in your own voice, with the context " +
      "the customer needs (e.g. «Solo nos quedan 40 Cuadernos, ¿te anoto las 40?»). Owner only.",
    parameters: {
      type: "object",
      properties: {
        nickname: NICKNAME,
        text: { type: "string", description: "The message for the customer, in Spanish." },
      },
      required: ["nickname", "text"],
    },
  },
  cancelCustomerReminders: {
    name: "cancel_reminders",
    description: "Cancel this customer's pending scheduled messages (e.g. «ya no hace falta que me avises»).",
    parameters: { type: "object", properties: {} },
  },
  cancelOwnerReminders: {
    name: "cancel_reminders",
    description: "Cancel pending scheduled messages of a customer (by nickname), or the owner's own if no nickname.",
    parameters: { type: "object", properties: { nickname: { ...NICKNAME, description: "Customer; omit for the owner's own." } } },
  },
  upsertPaymentMethod: {
    name: "upsert_payment_method",
    description:
      "Add a way customers can pay, or change its data (one per kind and bank; reactivates a removed one). Put each " +
      "piece of data in its own field, without repeating it in notes. Returns how customers will see it. Owner only.",
    parameters: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["pago_movil", "transfer", "zelle", "binance", "cash", "other"],
          description: "pago_movil needs bank, phone, id_document; transfer needs bank, account, id_document; zelle email or phone; binance email or Pay ID (account); other needs notes." },
        bank: { type: "string", description: "Bank name as the owner said it, e.g. \"Banesco\", \"Venezuela\". Its official code is filled in automatically." },
        bank_code: { type: "string", description: "Only if the owner said a 4-digit code (it is checked against the bank). Never guess it." },
        phone: { type: "string", description: "Phone for Pago Móvil or Zelle, as given." },
        id_document: { type: "string", description: "Cédula or RIF, as given (e.g. \"V-12345678\")." },
        account: { type: "string", description: "Only the bank account number of a transfer, or a Binance Pay ID. Never for Pago Móvil." },
        email: { type: "string", description: "Email (Zelle, Binance)." },
        holder: { type: "string", description: "Account holder name, if given." },
        notes: { type: "string", description: "Only extra info that fits no field (e.g. \"solo en la tienda\")." },
        currency: { ...CURRENCY, description: "Only for cash/other, or if different from the default (pago_movil/transfer → VES, zelle/binance → USD)." },
      },
      required: ["kind"],
    },
  },
  removePaymentMethod: {
    name: "remove_payment_method",
    description:
      "Stop offering payment methods: one (by kind and bank, or by its name as listed) or all of them. Owner only.",
    parameters: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["pago_movil", "transfer", "zelle", "binance", "cash", "other"] },
        bank: { type: "string", description: "Bank name, if the method has one." },
        name: { type: "string", description: "The method's name exactly as listed (e.g. \"Pago Móvil Banesco\")." },
        all: { type: "boolean", description: "true to remove every payment method." },
      },
    },
  },
  listPaymentMethods: {
    name: "get_payment_methods",
    description: "The business's payment methods, already formatted for WhatsApp (copy `formatted` as is).",
    parameters: { type: "object", properties: {} },
  },
  addProductMedia: {
    name: "add_product_media",
    description: "Save the photo or video in THIS message as a picture of a catalog product, so customers can see it. Owner only.",
    parameters: { type: "object", properties: { product: { type: "string", description: "Product name as in the catalog." } }, required: ["product"] },
  },
  removeProductMedia: {
    name: "remove_product_media",
    description: "Delete all photos and videos of a product (e.g. to replace them). Owner only.",
    parameters: { type: "object", properties: { product: { type: "string", description: "Product name as in the catalog." } }, required: ["product"] },
  },
  showProductMedia: {
    name: "show_product_media",
    description: "Send to this chat the photos/videos of a product, when someone wants to see it. They are sent before your reply. " +
      "If they were already sent a moment ago, it says so instead of repeating them.",
    parameters: {
      type: "object",
      properties: {
        product: { type: "string", description: "Product name as in the catalog." },
        resend: { type: "boolean", description: "true ONLY if the person says the photos did not arrive or they cannot find them. Never for «otra», «se puede ver mejor», «¿solo esa?»." },
      },
      required: ["product"],
    },
  },
  forwardToOwner: {
    name: "forward_to_owner",
    description: "Pass a request to the business owner (orders, prices, complaints, payments the customer claims).",
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string", description: "Short summary in Spanish of what the customer needs." },
      },
      required: ["summary"],
    },
  },
} as const satisfies Record<string, ToolDefinition>;
