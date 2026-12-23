import "dotenv/config";
import { describeError } from "./application/errors/describe_error.js";
import { ConnectionLossKind } from "./application/events/connection_loss_kind.js";
import { EventName } from "./application/events/event_name.js";
import { buildApplication, type Application } from "./bootstrap.js";
import { AppConfig } from "./config/app_config.js";

const EXIT_SUCCESS = 0;
const EXIT_FAILURE = 1;
const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM"] as const;
const HALT_REMINDER_INTERVAL_MS = 60 * 60 * 1000;

/** Punto de entrada: arma la aplicación, conecta con WhatsApp y maneja el apagado. */
async function main(): Promise<void> {
  const app = buildApplication(AppConfig.fromEnv(process.env));
  // bootstrap ya suscribió la alerta de Telegram; el bus entrega en orden, así que esto corre después.
  app.events.subscribe(EventName.CONNECTION_LOST, async ({ kind }) => onConnectionLost(app, kind));
  for (const signal of SHUTDOWN_SIGNALS) {
    process.once(signal, () => void shutdown(app, EXIT_SUCCESS));
  }
  app.logger.info("Starting WhatsApp bot");
  await app.start();
}

// Un corte temporal agotado se resuelve reiniciando (Docker lo hace al salir con error).
async function onConnectionLost(app: Application, kind: ConnectionLossKind): Promise<void> {
  if (kind === ConnectionLossKind.RECONNECT_EXHAUSTED) {
    return shutdown(app, EXIT_FAILURE);
  }
  haltForManualAction(app, kind);
}

// No se sale del proceso: Docker lo reiniciaría en bucle y repetiría la alerta en cada vuelta.
// El intervalo mantiene vivo el proceso y deja un recordatorio en los logs.
function haltForManualAction(app: Application, kind: ConnectionLossKind): void {
  const remind = () => app.logger.warn("Bot halted; waiting for manual action", { kind });
  remind();
  setInterval(remind, HALT_REMINDER_INTERVAL_MS);
}

async function shutdown(app: Application, exitCode: number): Promise<void> {
  app.logger.info("Shutting down", { exitCode });
  await app.stop();
  process.exit(exitCode);
}

main().catch((error: unknown) => {
  // El logger puede no existir si falló la configuración: stderr es la única salida segura.
  process.stderr.write(`Fatal error: ${describeError(error)}\n`);
  process.exit(EXIT_FAILURE);
});
