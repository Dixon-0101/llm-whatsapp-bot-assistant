import { downloadMediaMessage, type WAMessage } from "baileys";
import type { Logger as Pino } from "pino";
import type { MediaDownloader } from "./media_downloader.js";
import type { SocketProvider } from "./socket_provider.js";

/** Descarga medios con Baileys; si el enlace del archivo venció, le pide a WhatsApp uno nuevo. */
export class BaileysMediaDownloader implements MediaDownloader {
  constructor(
    private readonly sockets: SocketProvider,
    private readonly baileysLogger: Pino,
  ) {}

  async download(raw: WAMessage): Promise<Uint8Array> {
    const socket = this.sockets.getOpenSocket();
    return downloadMediaMessage(raw, "buffer", {}, {
      reuploadRequest: socket.updateMediaMessage,
      logger: this.baileysLogger,
    });
  }
}
