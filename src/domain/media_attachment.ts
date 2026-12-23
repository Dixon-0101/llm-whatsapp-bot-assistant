/** Tipo de archivo multimedia que se recibe o se envía. */
export enum MediaKind {
  IMAGE = "image",
  VIDEO = "video",
}

/** Archivo multimedia (foto o video) con su tipo MIME. */
export interface MediaAttachment {
  readonly data: Uint8Array;
  readonly mimeType: string;
}

/** Archivo que se envía por WhatsApp; el texto del mensaje va como pie de foto. */
export interface OutgoingMedia extends MediaAttachment {
  readonly kind: MediaKind;
}
