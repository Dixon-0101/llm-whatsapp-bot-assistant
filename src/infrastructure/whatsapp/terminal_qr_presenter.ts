import qrcode from "qrcode-terminal";
import type { QrPresenter } from "./qr_presenter.js";

const QR_HINT = "Escanea este código con WhatsApp > Dispositivos vinculados > Vincular un dispositivo";

/** Dibuja el QR en la terminal. */
export class TerminalQrPresenter implements QrPresenter {
  present(qr: string): void {
    // Es una pantalla para la persona, no un log: por eso va directo a stdout.
    qrcode.generate(qr, { small: true }, (drawing) => {
      process.stdout.write(`\n${QR_HINT}\n${drawing}\n`);
    });
  }
}
