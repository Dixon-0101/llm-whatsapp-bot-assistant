# LLM WhatsApp Sales Assistant

[Español](README.md) · **English**

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Node.js 20+](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)
![WhatsApp Baileys](https://img.shields.io/badge/WhatsApp-Baileys-25D366?logo=whatsapp&logoColor=white)
![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![License MIT](https://img.shields.io/badge/license-MIT-green)

A self-hosted WhatsApp assistant for small businesses: keeps a customer ledger (sales, payments and debts), manages a product catalog with stock and media, and uses an optional OpenAI-compatible LLM with tool calling to understand natural-language messages from both customers and the owner.

It can be configured for any business (name, assistant name, owner phones, currency, timezone, payment methods, catalog) through environment variables and chat commands.

> **Full case study on my portfolio:** [me.deprecadoporia.com/proyectos/llm-whatsapp-bot-assistant](https://me.deprecadoporia.com/proyectos/llm-whatsapp-bot-assistant)

## Why it matters

- Many small businesses track sales, payments and debts in notebooks or chat threads; when the owner is unavailable, nobody knows how much each customer owes.
- The assistant records customers, sales, payments and catalog items from the same chat, pins each customer's balance to their conversation, confirms payments and sends reminders.
- AI is **optional**: fixed Spanish owner commands work without an LLM, so the business keeps running even if the provider runs out of credits or the model fails. An OpenAI-compatible endpoint adds natural-language understanding and tools.

## Demo

![WhatsApp assistant demo: debt query and bolívar conversion](docs/assets/demo.gif)

Real chat: the owner asks who owes them and the amount in bolívares; the assistant replies with the list and the conversion using the day's BCV rate.

## Architecture

```mermaid
flowchart LR
    C["Customer<br/>WhatsApp"] <--> B["Assistant<br/>Baileys + Node.js/TypeScript"]
    O["Owner<br/>authorized phones"] <--> B
    B --> CMD["Deterministic commands<br/>no LLM"]
    B --> LLM["OpenAI-compatible LLM<br/>optional · tool calling"]
    B --> VOICE["AssemblyAI<br/>optional · voice notes"]
    B --> RATES["rates_api<br/>optional · currency conversion"]
    B --> DB[("PostgreSQL<br/>customers · sales · catalog · stock")]
    W["Workers<br/>reminders · pinned balance"] --> B
    B --> TG["Telegram alerts<br/>optional"]
```

## Features

- **WhatsApp integration** via Baileys (QR link, session persisted in a Docker volume).
- **Customer ledger:** records customers, sales, payments/credits, multi-currency balances (USD/VES/EUR), payment references, confirmation of customer-reported payments, reversal/restoration, and pinned balance messages in chats.
- **Catalog and inventory:** products, prices, wholesale prices, descriptions, photos/videos, stock movements, low-stock alerts and itemized product sales.
- **Payment methods:** configurable payment details (bank transfer, mobile payment, Zelle, cash, etc.) managed from chat.
- **Reminders:** scheduled messages to customers or the owner, including debt reminders.
- **Voice notes:** optional transcription with AssemblyAI and receipt-photo parsing with a vision-capable LLM.
- **AI + deterministic modes:** fixed Spanish owner commands work without an LLM; enabling an OpenAI-compatible endpoint adds natural-language understanding and tool calling.
- **Optional integrations:** external exchange-rates API and Telegram alerts.
- **PostgreSQL** persistence with automatic SQL migrations on startup.

## Tech stack

- **TypeScript / Node.js 20+**
- **Baileys** (WhatsApp Web)
- **PostgreSQL 17** + Docker Compose
- **OpenAI-compatible Chat Completions API** (optional; any provider/router with tool calling)
- **AssemblyAI** for voice transcription (optional)
- **Vitest** for unit and integration tests

## Project structure

```
src/
  application/     Use cases, ports, commands, agent tools and reply logic
  config/          Environment config, prompts, command texts and tool definitions
  domain/          Entities, value objects and domain errors
  infrastructure/  PostgreSQL, WhatsApp/Baileys, LLM client, transcription, alerts
  workers/         Background workers (reminders, pinned debt, connection alerts)
migrations/        PostgreSQL schema migrations (applied automatically)
tests/             Unit, component and PostgreSQL integration tests
scripts/           Helper scripts (integration test runner)
```

## Quick start

Requirements: Docker + Docker Compose, and a WhatsApp-capable phone number for the bot.

```bash
cp .env.example .env
# Edit .env with your business settings and secrets
docker compose up -d --build
```

Then follow the logs to link WhatsApp:

```bash
./logs-bot.sh
```

Scan the QR code from the bot's WhatsApp account: **Linked devices → Link a device**. The session is stored in the `whatsapp_auth` volume, so subsequent restarts don't require scanning again.

### Minimum `.env`

```env
BUSINESS_ID=mybusiness
BUSINESS_NAME=My Business
ASSISTANT_NAME=Assistant
OWNER_PHONES=04121234567
POSTGRES_PASSWORD=change_me_123
```

`OWNER_NAME` is optional: if empty, the assistant refers to the owner using `BUSINESS_NAME`. Everything else is optional too: you can run without an LLM (fixed commands only), without voice transcription, without exchange-rate conversion and without Telegram alerts.

### Enable natural-language AI (optional)

Set any OpenAI-compatible endpoint that supports `/chat/completions` with tool calling:

```env
LLM_BASE_URL=http://host.docker.internal:20128/v1
LLM_API_KEY=
LLM_MODEL=auto
```

When `LLM_BASE_URL` is empty, the assistant still handles the fixed owner commands and templates.

### Enable voice notes (optional)

```env
ASSEMBLYAI_API_KEY=your_key
TRANSCRIPTION_LANGUAGE=es
```

### Enable currency conversion (optional)

```env
RATES_API_URL=http://rates-api:8000
RATES_API_TOKEN=your_token
```

## Owner commands (examples)

The owner and authorized phones can send deterministic commands:

| command | what it does |
|---|---|
| `cliente 0412-1234567 Maria` | register a customer |
| `venta Maria 15 usd` | record a sale (currency and description optional) |
| `abono Maria 400 bs` | record a payment (converted to the customer's currency when a rate is configured) |
| `deuda Maria` / `deudas` | show one customer's debt or all outstanding debts |
| `pendientes` | customer-reported payments awaiting owner confirmation |
| `confirmar <reference>` | confirm a payment arrived |
| `anular <reference>` / `restaurar <reference>` | reverse or restore a payment |
| `ayuda` | show the command help |

In natural-language mode the assistant can also manage the catalog, stock, media, payment methods, reminders and customer messages through tools.

## Configuration

See [`.env.example`](.env.example) for the full list with comments. Main groups:

| Group | Variables |
|---|---|
| Business | `BUSINESS_ID`, `BUSINESS_NAME`, `ASSISTANT_NAME`, `OWNER_NAME`, `OWNER_PHONES`, `COUNTRY_CODE`, `DEFAULT_CURRENCY`, `TIMEZONE` |
| Database | `POSTGRES_PASSWORD`, `DATABASE_URL` |
| WhatsApp | `AUTH_DIR`, `MEDIA_DIR`, `REPLY_DELAY_MS`, `MESSAGE_BATCH_*`, `REPLY_QUOTE_MODE`, reconnect and pin settings |
| LLM | `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, timeouts, retries and history |
| Exchange rates | `RATES_API_URL`, `RATES_API_TOKEN` |
| Voice notes | `ASSEMBLYAI_API_KEY`, `TRANSCRIPTION_LANGUAGE` |
| Alerts | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` |

## Scripts

- `./logs-bot.sh` — follow bot logs (QR appears here on first run)
- `./restart-bot.sh` — rebuild and restart the bot container
- `./stop-bot.sh` — stop containers
- `./reset-session.sh` — delete the WhatsApp session volume and relink (asks for confirmation)

## Development and tests

```bash
npm ci
npm run typecheck
npm test                 # unit/component tests
npm run test:integration # disposable PostgreSQL in Docker
```

![Typecheck and 440 passing tests](docs/assets/tests.gif)

## Security and privacy notes

- **Never commit** `.env`, `auth/`, `media/`, logs or backups. They are already ignored by `.gitignore`.
- The WhatsApp session (`auth/`) is equivalent to a password; treating it as a secret prevents unauthorized access to the linked number.
- Use a dedicated phone number for the bot when possible.
- This project uses Baileys (an unofficial WhatsApp client). Check WhatsApp's terms and policies before using it in production; use it responsibly and at your own risk.

## License

MIT — see [LICENSE](LICENSE).
