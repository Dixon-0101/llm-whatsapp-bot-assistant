/** Muestra el código QR para vincular el teléfono. */
export interface QrPresenter {
  present(qr: string): void;
}
