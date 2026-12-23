import type { MediaDownloader } from "../../src/infrastructure/whatsapp/media_downloader.js";

/** Descargador falso: devuelve bytes fijos o falla. */
export class FakeMediaDownloader implements MediaDownloader {
  downloads = 0;

  constructor(private readonly result: Uint8Array | Error = new Uint8Array([1, 2, 3])) {}

  async download(): Promise<Uint8Array> {
    this.downloads += 1;
    if (this.result instanceof Error) {
      throw this.result;
    }
    return this.result;
  }
}
