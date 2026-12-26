# Asistente de ventas por WhatsApp con LLM

**Español** · [English](README.en.md)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Node.js 20+](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)
![WhatsApp Baileys](https://img.shields.io/badge/WhatsApp-Baileys-25D366?logo=whatsapp&logoColor=white)
![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![License MIT](https://img.shields.io/badge/license-MIT-green)

Un asistente de WhatsApp autoalojado para pequeños comercios: lleva la cuenta de clientes (ventas, abonos y deudas), administra un catálogo de productos con inventario y multimedia, y usa opcionalmente un LLM compatible con OpenAI con *tool calling* para entender mensajes en lenguaje natural tanto de clientes como de la dueña o dueño del negocio.

Es configurable para cualquier negocio (nombre, nombre de la asistente, teléfonos autorizados, moneda, zona horaria, métodos de pago, catálogo) mediante variables de entorno y comandos de chat.

> **Caso completo en el portafolio:** [me.deprecadoporia.com/proyectos/llm-whatsapp-bot-assistant](https://me.deprecadoporia.com/proyectos/llm-whatsapp-bot-assistant)

## Por qué importa

- Muchos comercios chicos llevan ventas, abonos y deudas en cuadernos o chats; si la dueña o dueño no está disponible, nadie sabe cuánto debe cada cliente.
- El asistente registra clientes, ventas, abonos y catálogo desde el mismo chat, fija el saldo de cada cliente en su conversación, confirma pagos y envía recordatorios.
- La IA es **opcional**: los comandos fijos en español funcionan sin LLM, así el negocio sigue operando aunque se acaben los créditos del proveedor o falle el modelo. Con un endpoint compatible con OpenAI se suma comprensión de lenguaje natural y herramientas.

## Demo

![Demo del asistente de WhatsApp: consulta de deudas y conversión a bolívares](docs/assets/demo.gif)

Chat real: el dueño pregunta quiénes le deben y el monto en bolívares; el asistente responde con la lista y la conversión a la tasa BCV del día.

## Arquitectura

```mermaid
flowchart LR
    C["Cliente<br/>WhatsApp"] <--> B["Asistente<br/>Baileys + Node.js/TypeScript"]
    O["Dueña / dueño<br/>teléfonos autorizados"] <--> B
    B --> CMD["Comandos deterministas<br/>sin LLM"]
    B --> LLM["LLM compatible con OpenAI<br/>opcional · tool calling"]
    B --> VOICE["AssemblyAI<br/>opcional · notas de voz"]
    B --> RATES["rates_api<br/>opcional · conversión de monedas"]
    B --> DB[("PostgreSQL<br/>clientes · ventas · catálogo · stock")]
    W["Workers<br/>recordatorios · saldo fijado"] --> B
    B --> TG["Alertas por Telegram<br/>opcional"]
```

## Características

- **Integración con WhatsApp** mediante Baileys (vinculación por QR y sesión persistida en un volumen de Docker).
- **Cuenta corriente de clientes:** registra clientes, ventas, pagos/abonos, saldos en varias monedas (USD/VES/EUR), referencias de pago, confirmación de pagos avisados por clientes, anulación/restauración y mensaje de saldo fijado en el chat.
- **Catálogo e inventario:** productos, precios, precios al mayor, descripciones, fotos/videos, movimientos de stock, avisos de últimas unidades y ventas detalladas por producto.
- **Métodos de pago:** datos de pago configurables (transferencia, Pago Móvil, Zelle, efectivo, etc.) administrados desde el chat.
- **Recordatorios:** mensajes programados a clientes o a la dueña/dueño, incluidos recordatorios de deuda.
- **Notas de voz:** transcripción opcional con AssemblyAI y lectura de comprobantes con un LLM con visión.
- **Modo IA + modo determinista:** los comandos fijos en español funcionan sin LLM; al habilitar un endpoint compatible con OpenAI se suma comprensión de lenguaje natural y uso de herramientas.
- **Integraciones opcionales:** API externa de tasas de cambio y alertas por Telegram.
- **PostgreSQL** con migraciones SQL automáticas al iniciar.

## Tecnologías

- **TypeScript / Node.js 20+**
- **Baileys** (WhatsApp Web)
- **PostgreSQL 17** + Docker Compose
- **API de Chat Completions compatible con OpenAI** (opcional; cualquier proveedor/router con *tool calling*)
- **AssemblyAI** para transcripción de voz (opcional)
- **Vitest** para pruebas unitarias y de integración

## Estructura del proyecto

```
src/
  application/     Casos de uso, puertos, comandos, herramientas del agente y lógica de respuestas
  config/          Configuración por entorno, prompts, textos de comandos y definiciones de herramientas
  domain/          Entidades, objetos de valor y errores de dominio
  infrastructure/  PostgreSQL, WhatsApp/Baileys, cliente LLM, transcripción, alertas
  workers/         Workers en segundo plano (recordatorios, saldo fijado, alertas de conexión)
migrations/        Migraciones del esquema PostgreSQL (se aplican automáticamente)
tests/             Pruebas unitarias, de componentes y de integración con PostgreSQL
scripts/           Scripts auxiliares (ejecutor de pruebas de integración)
```

## Inicio rápido

Requisitos: Docker + Docker Compose y un número de teléfono con WhatsApp para el bot.

```bash
cp .env.example .env
# Edita .env con los datos de tu negocio y tus secretos
docker compose up -d --build
```

Luego sigue los logs para vincular WhatsApp:

```bash
./logs-bot.sh
```

Escanea el código QR desde la cuenta de WhatsApp del bot: **Dispositivos vinculados → Vincular un dispositivo**. La sesión queda guardada en el volumen `whatsapp_auth`, así que los reinicios posteriores no piden escanear de nuevo.

### `.env` mínimo

```env
BUSINESS_ID=mybusiness
BUSINESS_NAME=Mi Negocio
ASSISTANT_NAME=Asistente
OWNER_PHONES=04121234567
POSTGRES_PASSWORD=change_me_123
```

`OWNER_NAME` es opcional: si se deja vacío, la asistente se refiere a la dueña o dueño usando `BUSINESS_NAME`. Todo lo demás también es opcional: puedes funcionar sin LLM (solo comandos fijos), sin transcripción de voz, sin conversión de monedas y sin alertas de Telegram.

### Habilitar IA en lenguaje natural (opcional)

Configura cualquier endpoint compatible con OpenAI que soporte `/chat/completions` con *tool calling*:

```env
LLM_BASE_URL=http://host.docker.internal:20128/v1
LLM_API_KEY=
LLM_MODEL=auto
```

Si `LLM_BASE_URL` está vacío, la asistente igualmente atiende los comandos fijos y las plantillas.

### Habilitar notas de voz (opcional)

```env
ASSEMBLYAI_API_KEY=tu_key
TRANSCRIPTION_LANGUAGE=es
```

### Habilitar conversión de monedas (opcional)

```env
RATES_API_URL=http://rates-api:8000
RATES_API_TOKEN=tu_token
```

## Comandos de la dueña/dueño (ejemplos)

La dueña o dueño y los teléfonos autorizados pueden enviar comandos deterministas:

| comando | qué hace |
|---|---|
| `cliente 0412-1234567 Maria` | registra un cliente |
| `venta Maria 15 usd` | anota una venta (moneda y descripción opcionales) |
| `abono Maria 400 bs` | anota un abono (se convierte a la moneda del cliente si hay tasa configurada) |
| `deuda Maria` / `deudas` | muestra la deuda de un cliente o todas las deudas pendientes |
| `pendientes` | pagos avisados por clientes pendientes de confirmación |
| `confirmar <referencia>` | confirma que un pago llegó |
| `anular <referencia>` / `restaurar <referencia>` | anula o restaura un pago |
| `ayuda` | muestra la ayuda de comandos |

En modo de lenguaje natural, la asistente también puede administrar el catálogo, stock, multimedia, métodos de pago, recordatorios y mensajes a clientes mediante herramientas.

## Configuración

Consulta [`.env.example`](.env.example) para la lista completa con comentarios. Grupos principales:

| Grupo | Variables |
|---|---|
| Negocio | `BUSINESS_ID`, `BUSINESS_NAME`, `ASSISTANT_NAME`, `OWNER_NAME`, `OWNER_PHONES`, `COUNTRY_CODE`, `DEFAULT_CURRENCY`, `TIMEZONE` |
| Base de datos | `POSTGRES_PASSWORD`, `DATABASE_URL` |
| WhatsApp | `AUTH_DIR`, `MEDIA_DIR`, `REPLY_DELAY_MS`, `MESSAGE_BATCH_*`, `REPLY_QUOTE_MODE`, reconexión y fijado |
| LLM | `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, timeouts, reintentos e historial |
| Tasas de cambio | `RATES_API_URL`, `RATES_API_TOKEN` |
| Notas de voz | `ASSEMBLYAI_API_KEY`, `TRANSCRIPTION_LANGUAGE` |
| Alertas | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` |

## Scripts

- `./logs-bot.sh` — ver los logs del bot (el QR aparece aquí la primera vez)
- `./restart-bot.sh` — reconstruir y reiniciar el contenedor del bot
- `./stop-bot.sh` — detener los contenedores
- `./reset-session.sh` — borrar el volumen de la sesión de WhatsApp y volver a vincular (pide confirmación)

## Desarrollo y pruebas

```bash
npm ci
npm run typecheck
npm test                 # pruebas unitarias y de componentes
npm run test:integration # PostgreSQL desechable en Docker
```

![Typecheck y 440 pruebas pasando](docs/assets/tests.gif)

## Seguridad y privacidad

- **Nunca subas** `.env`, `auth/`, `media/`, logs ni respaldos. Ya están ignorados en `.gitignore`.
- La sesión de WhatsApp (`auth/`) equivale a una contraseña; trátala como un secreto para evitar accesos no autorizados al número vinculado.
- Usa un número de teléfono dedicado para el bot cuando sea posible.
- Este proyecto usa Baileys (cliente no oficial de WhatsApp). Revisa los términos y políticas de WhatsApp antes de usarlo en producción; úsalo de forma responsable y bajo tu propio riesgo.

## Licencia

MIT — ver [LICENSE](LICENSE).
