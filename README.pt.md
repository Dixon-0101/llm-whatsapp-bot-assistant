# Assistente de vendas por WhatsApp com LLM

[Español](README.md) · [English](README.en.md) · **Português**

Um assistente de WhatsApp auto-hospedado para pequenos negócios: mantém o cadastro de clientes (vendas, pagamentos e dívidas), gerencia um catálogo de produtos com estoque e mídia e usa opcionalmente um LLM compatível com OpenAI com *tool calling* para entender mensagens em linguagem natural de clientes e do dono ou dona do negócio.

É configurável para qualquer negócio (nome, nome da assistente, telefones autorizados, moeda, fuso horário, métodos de pagamento, catálogo) por meio de variáveis de ambiente e comandos de chat.

## Características

- **Integração com WhatsApp** via Baileys (vinculação por QR e sessão persistida em um volume Docker).
- **Conta corrente de clientes:** registra clientes, vendas, pagamentos, saldos em várias moedas (USD/VES/EUR), referências de pagamento, confirmação de pagamentos informados por clientes, estorno/restauração e mensagem de saldo fixada no chat.
- **Catálogo e estoque:** produtos, preços, preços no atacado, descrições, fotos/vídeos, movimentações de estoque, avisos de últimas unidades e vendas detalhadas por produto.
- **Métodos de pagamento:** dados de pagamento configuráveis (transferência, Pago Móvil, Zelle, dinheiro etc.) administrados pelo chat.
- **Lembretes:** mensagens agendadas para clientes ou para o dono/dona, incluindo lembretes de dívida.
- **Notas de voz:** transcrição opcional com AssemblyAI e leitura de comprovantes com um LLM com visão.
- **Modo IA + modo determinístico:** os comandos fixos em espanhol funcionam sem LLM; ao habilitar um endpoint compatível com OpenAI, ganha compreensão de linguagem natural e uso de ferramentas.
- **Integrações opcionais:** API externa de taxas de câmbio e alertas por Telegram.
- **PostgreSQL** com migrações SQL automáticas na inicialização.

## Tecnologias

- **TypeScript / Node.js 20+**
- **Baileys** (WhatsApp Web)
- **PostgreSQL 17** + Docker Compose
- **API de Chat Completions compatível com OpenAI** (opcional; qualquer provedor/roteador com *tool calling*)
- **AssemblyAI** para transcrição de voz (opcional)
- **Vitest** para testes unitários e de integração

## Estrutura do projeto

```
src/
  application/     Casos de uso, portas, comandos, ferramentas do agente e lógica de respostas
  config/          Configuração por ambiente, prompts, textos de comandos e definições de ferramentas
  domain/          Entidades, objetos de valor e erros de domínio
  infrastructure/  PostgreSQL, WhatsApp/Baileys, cliente LLM, transcrição, alertas
  workers/         Workers em segundo plano (lembretes, saldo fixado, alertas de conexão)
migrations/        Migrações do esquema PostgreSQL (aplicadas automaticamente)
tests/             Testes unitários, de componentes e de integração com PostgreSQL
scripts/           Scripts auxiliares (executor de testes de integração)
```

## Início rápido

Requisitos: Docker + Docker Compose e um número de telefone com WhatsApp para o bot.

```bash
cp .env.example .env
# Edite .env com os dados do seu negócio e seus segredos
docker compose up -d --build
```

Depois acompanhe os logs para vincular o WhatsApp:

```bash
./logs-bot.sh
```

Escaneie o código QR da conta de WhatsApp do bot: **Dispositivos vinculados → Vincular um dispositivo**. A sessão fica salva no volume `whatsapp_auth`, então reinícios posteriores não exigem escanear novamente.

### `.env` mínimo

```env
BUSINESS_ID=mybusiness
BUSINESS_NAME=Meu Negócio
ASSISTANT_NAME=Assistente
OWNER_PHONES=04121234567
POSTGRES_PASSWORD=change_me_123
```

`OWNER_NAME` é opcional: se vazio, a assistente se refere ao dono/dona usando `BUSINESS_NAME`. Todo o resto também é opcional: você pode rodar sem LLM (apenas comandos fixos), sem transcrição de voz, sem conversão de moedas e sem alertas do Telegram.

### Habilitar IA em linguagem natural (opcional)

Configure qualquer endpoint compatível com OpenAI que suporte `/chat/completions` com *tool calling*:

```env
LLM_BASE_URL=http://host.docker.internal:20128/v1
LLM_API_KEY=
LLM_MODEL=auto
```

Se `LLM_BASE_URL` estiver vazio, a assistente continua atendendo os comandos fixos e os modelos de mensagem.

### Habilitar notas de voz (opcional)

```env
ASSEMBLYAI_API_KEY=sua_key
TRANSCRIPTION_LANGUAGE=es
```

### Habilitar conversão de moedas (opcional)

```env
RATES_API_URL=http://rates-api:8000
RATES_API_TOKEN=seu_token
```

## Comandos do dono/dona (exemplos)

O dono/dona e os telefones autorizados podem enviar comandos determinísticos:

- `cliente 0412-1234567 Maria` — registra um cliente
- `venta Maria 15 usd` — registra uma venda (moeda e descrição opcionais)
- `abono Maria 400 bs` — registra um pagamento (convertido para a moeda do cliente quando há taxa configurada)
- `deuda Maria` / `deudas` — mostra a dívida de um cliente ou todas as dívidas pendentes
- `pendientes` — pagamentos informados por clientes aguardando confirmação
- `confirmar <referência>` — confirma que um pagamento chegou
- `anular <referência>` / `restaurar <referência>` — estorna ou restaura um pagamento
- `ayuda` — mostra a ajuda dos comandos

No modo de linguagem natural, a assistente também pode administrar catálogo, estoque, mídia, métodos de pagamento, lembretes e mensagens para clientes por ferramentas.

## Configuração

Veja [`.env.example`](.env.example) para a lista completa com comentários. Principais grupos:

| Grupo | Variáveis |
|---|---|
| Negócio | `BUSINESS_ID`, `BUSINESS_NAME`, `ASSISTANT_NAME`, `OWNER_NAME`, `OWNER_PHONES`, `COUNTRY_CODE`, `DEFAULT_CURRENCY`, `TIMEZONE` |
| Banco de dados | `POSTGRES_PASSWORD`, `DATABASE_URL` |
| WhatsApp | `AUTH_DIR`, `MEDIA_DIR`, `REPLY_DELAY_MS`, `MESSAGE_BATCH_*`, `REPLY_QUOTE_MODE`, reconexão e fixação |
| LLM | `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, timeouts, tentativas e histórico |
| Taxas de câmbio | `RATES_API_URL`, `RATES_API_TOKEN` |
| Notas de voz | `ASSEMBLYAI_API_KEY`, `TRANSCRIPTION_LANGUAGE` |
| Alertas | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` |

## Scripts

- `./logs-bot.sh` — acompanhar os logs do bot (o QR aparece aqui na primeira execução)
- `./restart-bot.sh` — reconstruir e reiniciar o contêiner do bot
- `./stop-bot.sh` — parar os contêineres
- `./reset-session.sh` — apagar o volume da sessão do WhatsApp e vincular de novo (pede confirmação)

## Desenvolvimento e testes

```bash
npm ci
npm run typecheck
npm test                 # testes unitários e de componentes
npm run test:integration # PostgreSQL descartável em Docker
```

## Segurança e privacidade

- **Nunca envie** `.env`, `auth/`, `media/`, logs ou backups. Eles já estão ignorados no `.gitignore`.
- A sessão do WhatsApp (`auth/`) equivale a uma senha; trate-a como segredo para evitar acesso não autorizado ao número vinculado.
- Use um número de telefone dedicado para o bot quando possível.
- Este projeto usa Baileys (cliente não oficial do WhatsApp). Verifique os termos e políticas do WhatsApp antes de usar em produção; use com responsabilidade e por sua conta e risco.

## Licença

MIT — veja [LICENSE](LICENSE).
