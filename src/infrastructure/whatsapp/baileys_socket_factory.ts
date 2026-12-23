import makeWASocket, {
  Browsers,
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  useMultiFileAuthState,
  type WASocket,
  type WAVersion,
} from "baileys";
import type { Logger as Pino } from "pino";
import type { SocketFactory } from "./socket_factory.js";

const BROWSER_NAME = "Chrome";

interface VersionProbe {
  version: WAVersion;
  isLatest: boolean;
}

/**
 * Revisión de WhatsApp Web con la que Baileys se presenta. WhatsApp rechaza con 405 las revisiones viejas
 * al vincular un teléfono (la conexión se cierra sin mostrar el QR): la constante del paquete
 * (2.3000.x) quedó deprecada, así que se prefiere la revisión viva que publica el sw.js de WhatsApp.
 */
export async function latestWaWebVersion(
  live: () => Promise<VersionProbe> = fetchLatestWaWebVersion,
  bundled: () => Promise<VersionProbe> = fetchLatestBaileysVersion,
): Promise<WAVersion> {
  try {
    const fromWhatsApp = await live();
    if (fromWhatsApp.isLatest) {
      return fromWhatsApp.version;
    }
  } catch {
    // sw.js inalcanzable: seguir con la constante del paquete.
  }
  return (await bundled()).version;
}

/** Crea sockets de Baileys con la sesión persistida en disco (no hay que re-escanear al reiniciar). */
export class BaileysSocketFactory implements SocketFactory {
  constructor(
    private readonly authDir: string,
    private readonly baileysLogger: Pino,
    private readonly versionResolver: () => Promise<WAVersion> = latestWaWebVersion,
  ) {}

  async create(): Promise<WASocket> {
    const { state, saveCreds } = await useMultiFileAuthState(this.authDir);
    const version = await this.versionResolver();
    const socket = makeWASocket({
      auth: state,
      version,
      logger: this.baileysLogger,
      browser: Browsers.ubuntu(BROWSER_NAME),
      markOnlineOnConnect: false,
    });
    socket.ev.on("creds.update", saveCreds);
    return socket;
  }
}
