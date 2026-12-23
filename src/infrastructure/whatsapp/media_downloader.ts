import type { WAMessage } from "baileys";

/** Descarga el contenido (audio, imagen…) de un mensaje de WhatsApp. */
export interface MediaDownloader {
  download(raw: WAMessage): Promise<Uint8Array>;
}
